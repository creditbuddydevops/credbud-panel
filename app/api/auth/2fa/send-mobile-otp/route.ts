import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePrimarySession, requireSession } from "@/lib/auth";
import { clearOtpChallenge, createOtpChallenge } from "@/lib/auditor";
import { checkRateLimit, safeErrorMessage } from "@/lib/security";

const SendPhoneSchema = z.object({
  phone: z.string().max(16).optional(),
});

function normalizeIndianPhone(value: unknown): string {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export async function POST(req: NextRequest) {
  const auth = await requirePrimarySession(req);
  if (auth.response) return auth.response;

  const apiKey = process.env.RENFLAIR_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "WhatsApp/SMS gateway is not configured on the server." },
      { status: 503 }
    );
  }

  const rl = checkRateLimit(`mobile-otp-send:${auth.session.uid}`, 4, 10 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many OTP requests. Please wait before retrying." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  let challengeCreated = false;

  try {
    const raw = await req.json().catch(() => ({}));
    const parsed = SendPhoneSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid phone number" }, { status: 400 });
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const db = adminDb();
    const [secretSnap, auditorSnap] = await Promise.all([
      db.collection("auditor_secrets").doc(auth.session.uid).get(),
      db.collection("auditor").doc(auth.session.uid).get(),
    ]);

    const secretData = secretSnap.data() || {};
    const secretPhone = normalizeIndianPhone(secretData.mobilePhone);
    const profilePhone = normalizeIndianPhone(auditorSnap.data()?.phone);
    const savedPhone = /^[6-9]\d{9}$/.test(secretPhone)
      ? secretPhone
      : /^[6-9]\d{9}$/.test(profilePhone)
      ? profilePhone
      : "";
    const inputPhone = normalizeIndianPhone(parsed.data.phone || savedPhone);

    // C-01 fix: block binding a brand-new mobile number from Step-1-only session if any MFA method is already enrolled
    const auditorMfa = auditorSnap.data()?.mfa || {};
    const hasAnyEnrolledMfa =
      Boolean(secretData.totpEnabled && secretData.encTotpSecret) ||
      Boolean(auditorMfa.enrolled && (auditorMfa.totpEnabled || auditorMfa.mobileOtpEnabled || auditorMfa.emailOtpEnabled));
    if (!savedPhone && hasAnyEnrolledMfa) {
      const mfaAuth = await requireSession(req);
      if (mfaAuth.response) {
        return NextResponse.json(
          { error: "Verify with your enrolled 2-step method before binding a mobile number." },
          { status: 403 }
        );
      }
    }

    if (!/^[6-9]\d{9}$/.test(inputPhone)) {
      return NextResponse.json({ error: "Enter a valid 10-digit Indian mobile number." }, { status: 400 });
    }

    const targetPhone = savedPhone || inputPhone;

    // Store pending phone so verify step binds it securely
    if (!secretPhone) {
      await db.collection("auditor_secrets").doc(auth.session.uid).set(
        savedPhone ? { mobilePhone: savedPhone, pendingMobilePhone: null } : { pendingMobilePhone: inputPhone },
        { merge: true }
      );
    }

    const challenge = await createOtpChallenge({
      uid: auth.session.uid,
      purpose: "mobile_2fa",
      target: targetPhone,
    });

    if (!challenge.ok || !challenge.code) {
      return NextResponse.json({ error: challenge.message || "Wait before resending" }, { status: 429 });
    }
    challengeCreated = true;

    const country = (process.env.RENFLAIR_DEFAULT_COUNTRY || "91").replace(/\D/g, "") || "91";
    const url = new URL("https://whatsapp.renflair.in/V1.php");
    url.searchParams.set("API", apiKey);
    url.searchParams.set("PHONE", targetPhone);
    url.searchParams.set("OTP", challenge.code);
    url.searchParams.set("COUNTRY", country);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const gatewayRes = await fetch(url.toString(), {
      method: "GET",
      headers: { "User-Agent": "CreditbuddyControl/2.0" },
      signal: controller.signal,
    });
    clearTimeout(timer);

    const responseText = await gatewayRes.text();
    if (!gatewayRes.ok) {
      await clearOtpChallenge(auth.session.uid, "mobile_2fa");
      return NextResponse.json({ error: "WhatsApp/SMS gateway rejected request." }, { status: 502 });
    }

    try {
      const body = JSON.parse(responseText) as {
        status?: string | boolean;
        message?: string;
        error?: string;
      };
      const statusStr = String(body.status ?? "").toUpperCase();
      if (statusStr === "ERROR" || statusStr === "FAILED" || statusStr === "FAIL" || statusStr === "FALSE") {
        await clearOtpChallenge(auth.session.uid, "mobile_2fa");
        return NextResponse.json(
          { error: body.message || body.error || "WhatsApp/SMS gateway reported an error." },
          { status: 502 }
        );
      }
    } catch {
      if (/\b(error|failed|invalid)\b/i.test(responseText)) {
        await clearOtpChallenge(auth.session.uid, "mobile_2fa");
        return NextResponse.json(
          { error: "WhatsApp/SMS gateway reported an error." },
          { status: 502 }
        );
      }
    }

    return NextResponse.json({
      success: true,
      message: `Verification code sent to +${country} ${targetPhone.slice(0, 2)}******${targetPhone.slice(-2)}`,
    });
  } catch (err) {
    if (challengeCreated) {
      await clearOtpChallenge(auth.session.uid, "mobile_2fa");
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to send verification code") },
      { status: 500 }
    );
  }
}
