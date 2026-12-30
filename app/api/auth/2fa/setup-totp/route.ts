import { NextRequest, NextResponse } from "next/server";
import { requirePrimarySession, requireSession } from "@/lib/auth";
import { encryptSecret } from "@/lib/mfaCrypto";
import { generateTotpSetup } from "@/lib/totp";
import { checkRateLimit, safeErrorMessage, writeAuditLog } from "@/lib/security";

export async function POST(req: NextRequest) {
  const auth = await requirePrimarySession(req);
  if (auth.response) return auth.response;

  const rl = checkRateLimit(`totp-setup:${auth.session.uid}`, 6, 10 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many authenticator setup attempts. Wait before retrying." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const db = adminDb();
    const secretRef = db.collection("auditor_secrets").doc(auth.session.uid);
    const [secretSnap, auditorSnap] = await Promise.all([
      secretRef.get(),
      db.collection("auditor").doc(auth.session.uid).get(),
    ]);
    const existing = secretSnap.data() || {};
    const auditorMfa = auditorSnap.data()?.mfa || {};
    const alreadyEnrolled =
      Boolean(existing.totpEnabled && existing.encTotpSecret) ||
      Boolean(auditorMfa.enrolled && (auditorMfa.totpEnabled || auditorMfa.mobileOtpEnabled || auditorMfa.emailOtpEnabled));

    // C-01 fix: never allow a Step-1-only session to enroll/overwrite TOTP on an already-enrolled account
    if (alreadyEnrolled) {
      const mfaAuth = await requireSession(req);
      if (mfaAuth.response) {
        return NextResponse.json(
          { error: "Complete 2-step verification with your existing method before changing your authenticator app." },
          { status: 403 }
        );
      }
    }

    const setup = await generateTotpSetup(auth.session.email || auth.session.uid);
    const encPending = encryptSecret(setup.secret);

    await secretRef.set(
      {
        encPendingTotpSecret: encPending,
        pendingUpdatedAt: new Date().toISOString(),
        email: auth.session.email,
      },
      { merge: true }
    );

    await writeAuditLog({
      actor: auth.session,
      action: "auth.2fa_totp_setup_started",
      target: `auditor:${auth.session.uid}`,
      summary: "Generated encrypted pending TOTP enrollment secret",
      req,
    });

    return NextResponse.json({
      qrCodeDataUrl: setup.qrCodeDataUrl,
      manualEntryKey: setup.secret,
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to initialize authenticator setup") },
      { status: 500 }
    );
  }
}
