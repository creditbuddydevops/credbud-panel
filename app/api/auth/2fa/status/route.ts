import { NextRequest, NextResponse } from "next/server";
import { requirePrimarySession } from "@/lib/auth";
import { getAuditorByUid, isEmailOtpConfigured } from "@/lib/auditor";
import { maskPii } from "@/lib/rbac";

export async function GET(req: NextRequest) {
  const auth = await requirePrimarySession(req);
  if (auth.response) return auth.response;

  const { adminDb } = await import("@/lib/firebaseAdmin");
  const [auditor, secretSnap] = await Promise.all([
    getAuditorByUid(auth.session.uid),
    adminDb().collection("auditor_secrets").doc(auth.session.uid).get(),
  ]);

  const secret = secretSnap.data() || {};
  const rawPhone = String(secret.mobilePhone || auditor?.phone || "");
  const phoneDigits = rawPhone.replace(/\D/g, "");
  const maskedPhone =
    phoneDigits.length >= 10
      ? `+91 ${phoneDigits.slice(-10, -8)}******${phoneDigits.slice(-2)}`
      : "";

  return NextResponse.json({
    data: {
      uid: auth.session.uid,
      displayName: auth.session.displayName,
      role: auth.session.role,
      maskedEmail: auth.session.email ? maskPii(auth.session.email) : "",
      maskedPhone,
      hasPhone: maskedPhone.length > 0,
      totpEnabled: Boolean(secret.totpEnabled && secret.encTotpSecret),
      emailOtpEnabled: isEmailOtpConfigured() && Boolean(auth.session.email),
      mobileOtpEnabled: Boolean(secret.mobileOtpEnabled && maskedPhone.length > 0),
      backupCodesRemaining: Array.isArray(secret.backupCodeHashes) ? secret.backupCodeHashes.length : 0,
      emailDeliveryAvailable: isEmailOtpConfigured(),
      mobileDeliveryAvailable: Boolean(process.env.RENFLAIR_API_KEY),
      mfaEnrolled: Boolean(secret.totpEnabled || secret.mobileOtpEnabled || auditor?.mfa?.enrolled),
    },
  });
}
