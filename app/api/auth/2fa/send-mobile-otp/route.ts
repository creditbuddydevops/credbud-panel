import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePrimarySession } from "@/lib/auth";
import { createOtpChallenge } from "@/lib/auditor";
import { checkRateLimit, safeErrorMessage } from "@/lib/security";

const SendPhoneSchema = z.object({
  phone: z.string().max(16).optional(),
});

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

  try {
    const raw = await req.json().catch(() => ({}));
    const parsed = SendPhoneSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid phone number" }, { status: 400 });
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const db = adminDb();
    const secretSnap = await db.collection("auditor_secrets").doc(auth.session.uid).get();
    const savedPhone = String(secretSnap.data()?.mobilePhone || "");
    const inputPhone = (parsed.data.phone || savedPhone).replace(/\D/g, "").slice(-10);

    if (!/^[6-9]\d{9}$/.test(inputPhone)) {
      return NextResponse.json({ error: "Enter a valid 10-digit Indian mobile number." }, { status: 400 });
    }

    // Store pending phone so verify step binds it securely
    if (!savedPhone) {
      await db.collection("auditor_secrets").doc(auth.session.uid).set(
        { pendingMobilePhone: inputPhone },
        { merge: true }
      );
    }

    const targetPhone = savedPhone || inputPhone;
    const challenge = await createOtpChallenge({
      uid: auth.session.uid,
      purpose: "mobile_2fa",
      target: targetPhone,
    });

    if (!challenge.ok || !challenge.code) {
      return NextResponse.json({ error: challenge.message || "Wait before resending" }, { status: 429 });
    }

    const url = new URL("https://whatsapp.renflair.in/V1.php");
    url.searchParams.set("API", apiKey);
    url.searchParams.set("PHONE", targetPhone);
    url.searchParams.set("OTP", challenge.code);
    url.searchParams.set("COUNTRY", process.env.RENFLAIR_DEFAULT_COUNTRY || "91");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const gatewayRes = await fetch(url.toString(), {
      method: "GET",
      headers: { "User-Agent": "CreditbuddyControl/2.0" },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!gatewayRes.ok) {
      return NextResponse.json({ error: "WhatsApp/SMS gateway rejected request." }, { status: 502 });
    }

    return NextResponse.json({
      success: true,
      message: `Verification code sent to +91 ${targetPhone.slice(0, 2)}******${targetPhone.slice(-2)}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to send verification code") },
      { status: 500 }
    );
  }
}
