import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePrimarySession } from "@/lib/auth";
import { MFA_COOKIE_NAME, MFA_SESSION_TTL_MS, createMfaSession } from "@/lib/auditor";
import { hashBackupCode } from "@/lib/mfaCrypto";
import {
  checkRateLimit,
  safeErrorMessage,
  timingSafeEqualStr,
  writeAuditLog,
} from "@/lib/security";

const BackupSchema = z.object({
  code: z.string().min(8).max(16),
});

export async function POST(req: NextRequest) {
  const auth = await requirePrimarySession(req);
  if (auth.response) return auth.response;

  const rl = checkRateLimit(`backup-verify:${auth.session.uid}`, 6, 10 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many recovery attempts. Wait 10 minutes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const raw = await req.json();
    const parsed = BackupSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a valid recovery code" }, { status: 400 });
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const db = adminDb();
    const ref = db.collection("auditor_secrets").doc(auth.session.uid);
    const auditorRef = db.collection("auditor").doc(auth.session.uid);
    const candidate = hashBackupCode(auth.session.uid, parsed.data.code);

    // M-04 fix: atomically verify and consume single-use backup code inside a transaction
    const txResult = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const hashes: string[] = Array.isArray(snap.data()?.backupCodeHashes)
        ? snap.data()!.backupCodeHashes
        : [];
      if (hashes.length === 0) {
        return { ok: false as const, status: 400, error: "No recovery codes available for this account" };
      }

      const matchIndex = hashes.findIndex((h) => timingSafeEqualStr(h, candidate));
      if (matchIndex === -1) {
        return { ok: false as const, status: 400, error: "Invalid or already used recovery code" };
      }

      const remaining = hashes.filter((_, idx) => idx !== matchIndex);
      tx.set(ref, { backupCodeHashes: remaining }, { merge: true });
      tx.set(
        auditorRef,
        {
          mfa: { backupCodesRemaining: remaining.length },
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      return { ok: true as const, remainingCount: remaining.length };
    });

    if (!txResult.ok) {
      return NextResponse.json({ error: txResult.error }, { status: txResult.status });
    }
    const remainingCount = txResult.remainingCount;

    const mfaSession = await createMfaSession({
      uid: auth.session.uid,
      email: auth.session.email,
      role: auth.session.role,
      method: "backup_code",
      req,
    });

    await writeAuditLog({
      actor: auth.session,
      action: "auth.2fa_backup_code_used",
      target: `auditor:${auth.session.uid}`,
      summary: `Consumed recovery backup code (${remainingCount} remaining)`,
      req,
    });

    const response = NextResponse.json({
      success: true,
      backupCodesRemaining: remainingCount,
    });
    response.cookies.set(MFA_COOKIE_NAME, mfaSession.cookieValue, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: MFA_SESSION_TTL_MS / 1000,
      path: "/",
    });
    return response;
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Recovery verification failed") },
      { status: 500 }
    );
  }
}
