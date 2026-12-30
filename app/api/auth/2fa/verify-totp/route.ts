import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePrimarySession } from "@/lib/auth";
import { MFA_COOKIE_NAME, MFA_SESSION_TTL_MS, createMfaSession } from "@/lib/auditor";
import { decryptSecret, generateBackupCodes, hashBackupCode } from "@/lib/mfaCrypto";
import { verifyTotpToken } from "@/lib/totp";
import { checkRateLimit, safeErrorMessage, writeAuditLog } from "@/lib/security";

const VerifyTotpSchema = z.object({
  token: z.string().regex(/^\d{6}$/, "Enter the 6-digit authenticator code"),
});

export async function POST(req: NextRequest) {
  const auth = await requirePrimarySession(req);
  if (auth.response) return auth.response;

  const rl = checkRateLimit(`totp-verify:${auth.session.uid}`, 8, 5 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many verification attempts. Wait 5 minutes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const raw = await req.json();
    const parsed = VerifyTotpSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a valid 6-digit code" }, { status: 400 });
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const db = adminDb();
    const secretRef = db.collection("auditor_secrets").doc(auth.session.uid);
    const snap = await secretRef.get();
    const d = snap.data() || {};

    const isPendingEnrollment = Boolean(d.encPendingTotpSecret);
    const encrypted = String(d.encPendingTotpSecret || d.encTotpSecret || "");
    if (!encrypted) {
      return NextResponse.json(
        { error: "Authenticator app is not enrolled yet. Start setup first." },
        { status: 400 }
      );
    }

    const plainSecret = decryptSecret(encrypted);
    if (!plainSecret || !verifyTotpToken(parsed.data.token, plainSecret)) {
      return NextResponse.json({ error: "Invalid authenticator code." }, { status: 400 });
    }

    let issuedBackupCodes: string[] | undefined;
    if (isPendingEnrollment || !d.totpEnabled) {
      const existingHashes = Array.isArray(d.backupCodeHashes) ? d.backupCodeHashes : [];
      if (existingHashes.length === 0) {
        issuedBackupCodes = generateBackupCodes(8);
      }
      const nextHashes = issuedBackupCodes
        ? issuedBackupCodes.map((code) => hashBackupCode(auth.session.uid, code))
        : existingHashes;

      await secretRef.set(
        {
          encTotpSecret: encrypted,
          encPendingTotpSecret: null,
          totpEnabled: true,
          backupCodeHashes: nextHashes,
          totpVerifiedAt: new Date().toISOString(),
        },
        { merge: true }
      );

      await db.collection("auditor").doc(auth.session.uid).set(
        {
          mfa: {
            enrolled: true,
            totpEnabled: true,
            backupCodesRemaining: nextHashes.length,
          },
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    }

    const mfaSession = await createMfaSession({
      uid: auth.session.uid,
      email: auth.session.email,
      role: auth.session.role,
      method: "totp",
      req,
    });

    await writeAuditLog({
      actor: auth.session,
      action: isPendingEnrollment ? "auth.2fa_totp_enrolled" : "auth.2fa_totp_verified",
      target: `auditor:${auth.session.uid}`,
      summary: isPendingEnrollment ? "Enrolled Authenticator App + backup codes" : "Verified TOTP session",
      req,
    });

    const response = NextResponse.json({
      success: true,
      message: isPendingEnrollment ? "Authenticator App enrolled and session verified." : "Verified.",
      backupCodes: issuedBackupCodes,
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
      { error: safeErrorMessage(err, "Failed to verify authenticator code") },
      { status: 500 }
    );
  }
}
