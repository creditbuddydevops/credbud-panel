import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { clearSessionCacheForUid, requireSession } from "@/lib/auth";
import { isEmailOtpConfigured, verifyOtpChallenge } from "@/lib/auditor";
import { decryptSecret, generateBackupCodes, hashBackupCode } from "@/lib/mfaCrypto";
import { verifyTotpToken } from "@/lib/totp";
import { sendDirectEmail } from "@/lib/emailNotifier";
import {
  checkRateLimit,
  safeErrorMessage,
  sanitizeDocId,
  timingSafeEqualStr,
  writeAuditLog,
} from "@/lib/security";

const RegenBackupSchema = z.object({
  method: z.enum(["totp", "email", "backup"]),
  code: z.string().min(6).max(16),
});

export async function GET(req: NextRequest) {
  const auth = await requireSession(req);
  if (auth.response) return auth.response;

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const db = adminDb();
    const [sessionsSnap, secretSnap, auditorSnap] = await Promise.all([
      db
        .collection("auditor_sessions")
        .where("uid", "==", auth.session.uid)
        .where("revoked", "==", false)
        .get(),
      db.collection("auditor_secrets").doc(auth.session.uid).get(),
      db.collection("auditor").doc(auth.session.uid).get(),
    ]);

    const sessions = sessionsSnap.docs.map((d) => {
      const s = d.data();
      return {
        id: d.id,
        current: d.id === auth.session.mfaSessionId,
        method: s.method,
        ip: s.ip,
        userAgent: s.userAgent,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
      };
    });

    const sec = secretSnap.data() || {};
    const profilePhone = String(auditorSnap.data()?.phone || "");
    const hasPhone = Boolean(sec.mobilePhone || profilePhone);
    return NextResponse.json({
      data: {
        sessions,
        mfa: {
          totpEnabled: Boolean(sec.totpEnabled && sec.encTotpSecret),
          emailOtpEnabled: isEmailOtpConfigured(),
          mobileOtpEnabled: Boolean(sec.mobileOtpEnabled && hasPhone),
          backupCodesRemaining: Array.isArray(sec.backupCodeHashes) ? sec.backupCodeHashes.length : 0,
        },
        integrations: {
          resendEmail: isEmailOtpConfigured(),
          renflairWhatsApp: Boolean(process.env.RENFLAIR_API_KEY),
          ingestApiKey: Boolean(process.env.INGESTION_API_KEY && process.env.INGESTION_API_KEY.length >= 16),
          mfaEncryptionSecret: Boolean(
            (process.env.MFA_ENCRYPTION_KEY || process.env.SESSION_COOKIE_SECRET || "").length >= 16
          ),
        },
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load security status") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireSession(req);
  if (auth.response) return auth.response;

  // H-08 fix: rate-limit and require step-up 2FA verification before regenerating recovery codes
  const rl = checkRateLimit(`backup-regen:${auth.session.uid}`, 3, 60 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many recovery code regeneration attempts. Try again in an hour." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const raw = await req.json().catch(() => ({}));
    const parsed = RegenBackupSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Re-verify with your authenticator app, email OTP, or an existing backup code." },
        { status: 400 }
      );
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const db = adminDb();
    const secretRef = db.collection("auditor_secrets").doc(auth.session.uid);
    const secSnap = await secretRef.get();
    const sec = secSnap.data() || {};

    let verified = false;
    if (parsed.data.method === "totp") {
      if (!sec.totpEnabled || !sec.encTotpSecret) {
        return NextResponse.json({ error: "Authenticator app is not enabled." }, { status: 400 });
      }
      const plain = decryptSecret(String(sec.encTotpSecret));
      verified = Boolean(plain && verifyTotpToken(parsed.data.code.trim(), plain));
      if (verified) {
        const currentStep = Math.floor(Date.now() / 30_000);
        const replayed = await db.runTransaction(async (tx) => {
          const fresh = (await tx.get(secretRef)).data() || {};
          if (Number(fresh.lastTotpStep || 0) >= currentStep) return true;
          tx.set(secretRef, { lastTotpStep: currentStep }, { merge: true });
          return false;
        });
        if (replayed) {
          return NextResponse.json(
            { error: "This authenticator code was already used. Wait for the next code." },
            { status: 400 }
          );
        }
      }
    } else if (parsed.data.method === "email") {
      const otpCheck = await verifyOtpChallenge({
        uid: auth.session.uid,
        purpose: "email_2fa",
        code: parsed.data.code.trim(),
        expectedTarget: auth.session.email,
      });
      verified = otpCheck.valid;
      if (!verified) {
        return NextResponse.json({ error: otpCheck.message }, { status: 400 });
      }
    } else if (parsed.data.method === "backup") {
      const hashes: string[] = Array.isArray(sec.backupCodeHashes) ? sec.backupCodeHashes : [];
      const candidate = hashBackupCode(auth.session.uid, parsed.data.code);
      verified = hashes.some((h) => timingSafeEqualStr(h, candidate));
    }

    if (!verified) {
      return NextResponse.json({ error: "Step-up verification failed." }, { status: 403 });
    }

    const backupCodes = generateBackupCodes(8);
    const hashes = backupCodes.map((c) => hashBackupCode(auth.session.uid, c));

    await secretRef.set({ backupCodeHashes: hashes }, { merge: true });
    await db.collection("auditor").doc(auth.session.uid).set(
      { mfa: { backupCodesRemaining: hashes.length }, updatedAt: new Date().toISOString() },
      { merge: true }
    );

    await writeAuditLog({
      actor: auth.session,
      action: "auth.backup_codes_regenerated",
      target: `auditor:${auth.session.uid}`,
      summary: `Regenerated 8 single-use recovery backup codes (re-auth via ${parsed.data.method})`,
      req,
    });

    if (auth.session.email) {
      void sendDirectEmail({
        to: auth.session.email,
        severity: "warning",
        subject: "[Creditbuddy Security] Recovery backup codes regenerated",
        heading: "Your recovery backup codes were rotated",
        summary: "8 fresh single-use backup codes were generated for your dashboard account. All previous backup codes are now invalid.",
        details: [
          { label: "Verified via", value: parsed.data.method },
          { label: "Time", value: new Date().toISOString() },
        ],
        ctaLabel: "Review active sessions",
        ctaPath: "/settings",
      });
    }

    return NextResponse.json({ backupCodes });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to regenerate backup codes") },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireSession(req);
  if (auth.response) return auth.response;

  const sessionId = sanitizeDocId(req.nextUrl.searchParams.get("sessionId") || "");
  if (!sessionId) return NextResponse.json({ error: "Invalid session ID" }, { status: 400 });

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection("auditor_sessions").doc(sessionId);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.uid !== auth.session.uid) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }
    await ref.set({ revoked: true, revokedAt: new Date().toISOString() }, { merge: true });
    clearSessionCacheForUid(auth.session.uid);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to revoke session") },
      { status: 500 }
    );
  }
}
