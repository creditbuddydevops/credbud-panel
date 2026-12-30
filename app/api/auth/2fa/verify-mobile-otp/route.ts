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

    const result = await verifyOtpChallenge({
      uid: auth.session.uid,
      purpose: "mobile_2fa",
      code: parsed.data.otp,
    });
    if (!result.valid) {
      return NextResponse.json({ error: result.message }, { status: 400 });
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const db = adminDb();
    const secretRef = db.collection("auditor_secrets").doc(auth.session.uid);
    const auditorRef = db.collection("auditor").doc(auth.session.uid);
    const [secretSnap, auditorSnap] = await Promise.all([secretRef.get(), auditorRef.get()]);
    const secretData = secretSnap.data() || {};
    const auditorData = auditorSnap.data() || {};
    const verifiedPhone = String(
      secretData.mobilePhone || secretData.pendingMobilePhone || auditorData.phone || ""
    ).replace(/\D/g, "").slice(-10);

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
