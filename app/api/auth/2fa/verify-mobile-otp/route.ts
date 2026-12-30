import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePrimarySession } from "@/lib/auth";
import {
  MFA_COOKIE_NAME,
  MFA_SESSION_TTL_MS,
  createMfaSession,
  verifyOtpChallenge,
} from "@/lib/auditor";
import { generateBackupCodes, hashBackupCode } from "@/lib/mfaCrypto";
import { checkRateLimit, safeErrorMessage, writeAuditLog } from "@/lib/security";

const VerifyPhoneSchema = z.object({
  otp: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
});

export async function POST(req: NextRequest) {
  const auth = await requirePrimarySession(req);
  if (auth.response) return auth.response;

  const rl = checkRateLimit(`mobile-otp-verify:${auth.session.uid}`, 8, 5 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many verification attempts." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const raw = await req.json();
    const parsed = VerifyPhoneSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a valid 6-digit code" }, { status: 400 });
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const db = adminDb();
    const secretRef = db.collection("auditor_secrets").doc(auth.session.uid);
    const auditorRef = db.collection("auditor").doc(auth.session.uid);
    const [secretSnap, auditorSnap] = await Promise.all([secretRef.get(), auditorRef.get()]);
    const secretData = secretSnap.data() || {};
    const auditorData = auditorSnap.data() || {};
    const savedMobile = String(secretData.mobilePhone || auditorData.phone || "")
      .replace(/\D/g, "")
      .slice(-10);
    const pendingMobile = String(secretData.pendingMobilePhone || "")
      .replace(/\D/g, "")
      .slice(-10);

    // C-01 fix: prevent first-time mobile binding bypass if any MFA method is already enrolled without full MFA session
    const auditorMfa = auditorData.mfa || {};
    const hasAnyEnrolledMfa =
      Boolean(secretData.totpEnabled && secretData.encTotpSecret) ||
      Boolean(auditorMfa.enrolled && (auditorMfa.totpEnabled || auditorMfa.mobileOtpEnabled || auditorMfa.emailOtpEnabled));
    if (!secretData.mobilePhone && hasAnyEnrolledMfa) {
      const { requireSession } = await import("@/lib/auth");
      const mfaAuth = await requireSession(req);
      if (mfaAuth.response) {
        return NextResponse.json(
          { error: "Verify with your enrolled 2-step method before binding a mobile number." },
          { status: 403 }
        );
      }
    }

    const verifiedPhone = savedMobile || pendingMobile;
    if (!/^[6-9]\d{9}$/.test(verifiedPhone)) {
      return NextResponse.json(
        { error: "No pending mobile verification found. Request a new code first." },
        { status: 400 }
      );
    }

    const result = await verifyOtpChallenge({
      uid: auth.session.uid,
      purpose: "mobile_2fa",
      code: parsed.data.otp,
      expectedTarget: verifiedPhone,
    });
    if (!result.valid) {
      return NextResponse.json({ error: result.message }, { status: 400 });
    }

    const existingHashes = Array.isArray(secretData.backupCodeHashes)
      ? secretData.backupCodeHashes
      : [];
    const issuedBackupCodes = existingHashes.length === 0 ? generateBackupCodes(8) : undefined;
    const nextHashes = issuedBackupCodes
      ? issuedBackupCodes.map((code) => hashBackupCode(auth.session.uid, code))
      : existingHashes;

    const secretPatch: Record<string, unknown> = {
      mobileOtpEnabled: true,
      backupCodeHashes: nextHashes,
    };
    const mfaPatch: Record<string, unknown> = {
      enrolled: true,
      mobileOtpEnabled: true,
      backupCodesRemaining: nextHashes.length,
    };
    if (verifiedPhone) {
      secretPatch.mobilePhone = verifiedPhone;
      secretPatch.pendingMobilePhone = null;
    }

    await secretRef.set(secretPatch, { merge: true });
    await auditorRef.set(
      {
        ...(verifiedPhone ? { phone: verifiedPhone } : {}),
        mfa: mfaPatch,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    const mfaSession = await createMfaSession({
      uid: auth.session.uid,
      email: auth.session.email,
      role: auth.session.role,
      method: "mobile",
      req,
    });

    await writeAuditLog({
      actor: auth.session,
      action: "auth.2fa_mobile_verified",
      target: `auditor:${auth.session.uid}`,
      summary: "Verified WhatsApp/SMS 2-step code",
      req,
    });

    const response = NextResponse.json({
      success: true,
      message: "Mobile 2FA verified.",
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
      { error: safeErrorMessage(err, "Failed to verify mobile code") },
      { status: 500 }
    );
  }
}
