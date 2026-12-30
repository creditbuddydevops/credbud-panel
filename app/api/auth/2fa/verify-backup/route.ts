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
    const snap = await ref.get();
    const hashes: string[] = Array.isArray(snap.data()?.backupCodeHashes)
      ? snap.data()!.backupCodeHashes
      : [];

    if (hashes.length === 0) {
      return NextResponse.json({ error: "No recovery codes available for this account" }, { status: 400 });
    }

    const candidate = hashBackupCode(auth.session.uid, parsed.data.code);
    const matchIndex = hashes.findIndex((h) => timingSafeEqualStr(h, candidate));
    if (matchIndex === -1) {
      return NextResponse.json({ error: "Invalid or already used recovery code" }, { status: 400 });
    }

    const remaining = hashes.filter((_, idx) => idx !== matchIndex);
    await ref.set({ backupCodeHashes: remaining }, { merge: true });
    await db.collection("auditor").doc(auth.session.uid).set(
      {
        mfa: { backupCodesRemaining: remaining.length },
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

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
      summary: `Consumed recovery backup code (${remaining.length} remaining)`,
      req,
    });

    const response = NextResponse.json({
      success: true,
      backupCodesRemaining: remaining.length,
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
