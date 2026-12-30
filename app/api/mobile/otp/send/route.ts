import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hashOtp, sha256Hex } from "@/lib/mfaCrypto";
import { checkRateLimit, getClientIp, safeErrorMessage } from "@/lib/security";

const SendMobileOtpSchema = z.object({
  phone: z.string().min(10).max(16),
  countryCode: z.string().regex(/^\d{1,3}$/).optional(),
});

const OTP_TTL_MS = 5 * 60_000;
const OTP_COOLDOWN_MS = 30_000;
const OTP_MAX_ATTEMPTS = 5;

function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const ipLimit = checkRateLimit(`mobile-app-send-ip:${ip}`, 10, 10 * 60_000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many OTP requests. Wait before retrying." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } }
    );
  }

  try {
    const raw = await req.json().catch(() => null);
    const parsed = SendMobileOtpSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a valid 10-digit mobile number." }, { status: 400 });
    }

    const phone = normalizeIndianPhone(parsed.data.phone);
    if (!/^[6-9]\d{9}$/.test(phone)) {
      return NextResponse.json({ error: "Enter a valid 10-digit Indian mobile number." }, { status: 400 });
    }

    const phoneLimit = checkRateLimit(`mobile-app-send-phone:${phone}`, 4, 10 * 60_000);
    if (!phoneLimit.allowed) {
      return NextResponse.json(
        { error: "Too many codes sent to this number. Please wait 10 minutes." },
        { status: 429, headers: { "Retry-After": String(phoneLimit.retryAfterSec) } }
      );
    }

    // Play Console reviewer sandbox (env-driven only, never hardcoded in repo)
    const reviewerPhone = (process.env.PLAY_REVIEW_PHONE || "").replace(/\D/g, "").slice(-10);
    if (reviewerPhone && phone === reviewerPhone) {
      return NextResponse.json({ success: true, mode: "REVIEWER_MODE" });
    }

    const apiKey = process.env.RENFLAIR_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "OTP delivery service is not configured on the server." },
        { status: 503 }
      );
    }

    const { adminDb, isAdminConfigured } = await import("@/lib/firebaseAdmin");
    if (!isAdminConfigured()) {
      return NextResponse.json({ error: "Authentication backend unavailable." }, { status: 503 });
    }

    const db = adminDb();
    const docRef = db.collection("mobile_otps").doc(sha256Hex(`app:${phone}`));
    const code = crypto.randomInt(100000, 1000000).toString();
    const now = Date.now();

    const txResult = await db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      let attempts = 0;
      let expiresAtMs = now + OTP_TTL_MS;

      if (snap.exists) {
        const d = snap.data() || {};
        if (now - Number(d.sentAtMs || 0) < OTP_COOLDOWN_MS) {
          return { ok: false as const, message: "Wait 30 seconds before requesting another code." };
        }
        if (now < Number(d.expiresAtMs || 0)) {
          attempts = Number(d.attempts || 0);
          if (attempts >= OTP_MAX_ATTEMPTS) {
            return {
              ok: false as const,
              message: "Too many incorrect attempts. Wait for the verification window to expire.",
            };
          }
          expiresAtMs = Number(d.expiresAtMs);
        }
      }

      tx.set(docRef, {
        phoneHash: sha256Hex(phone),
        otpHash: hashOtp(`mobile-app:${phone}`, code),
        attempts,
        sentAtMs: now,
        expiresAtMs,
      });
      return { ok: true as const };
    });

    if (!txResult.ok) {
      return NextResponse.json({ error: txResult.message }, { status: 429 });
    }

    const country = (parsed.data.countryCode || process.env.RENFLAIR_DEFAULT_COUNTRY || "91").replace(/\D/g, "") || "91";
    const gatewayUrl = new URL("https://whatsapp.renflair.in/V1.php");
    gatewayUrl.searchParams.set("API", apiKey);
    gatewayUrl.searchParams.set("PHONE", phone);
    gatewayUrl.searchParams.set("OTP", code);
    gatewayUrl.searchParams.set("COUNTRY", country);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const gatewayRes = await fetch(gatewayUrl.toString(), {
      method: "GET",
      headers: { "User-Agent": "CreditbuddyAuth/2.0" },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!gatewayRes.ok) {
      await docRef.delete().catch(() => {});
      return NextResponse.json({ error: "OTP delivery failed. Please retry." }, { status: 502 });
    }

    const responseText = await gatewayRes.text();
    if (/\b(error|failed|invalid)\b/i.test(responseText) && !/\bsuccess\b/i.test(responseText)) {
      await docRef.delete().catch(() => {});
      return NextResponse.json({ error: "OTP gateway rejected request." }, { status: 502 });
    }

    return NextResponse.json({ success: true, mode: "SENT" });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Unable to send OTP right now.") },
      { status: 500 }
    );
  }
}
