import { NextRequest, NextResponse } from "next/server";
import { requirePrimarySession } from "@/lib/auth";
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
    const setup = await generateTotpSetup(auth.session.email || auth.session.uid);
    const encPending = encryptSecret(setup.secret);
    const { adminDb } = await import("@/lib/firebaseAdmin");

    await adminDb().collection("auditor_secrets").doc(auth.session.uid).set(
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
