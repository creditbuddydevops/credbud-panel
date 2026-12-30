import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hashOtp, sha256Hex } from "@/lib/mfaCrypto";
import {
  checkRateLimit,
  getClientIp,
  safeErrorMessage,
  timingSafeEqualStr,
} from "@/lib/security";

const VerifyMobileOtpSchema = z.object({
  phone: z.string().min(10).max(16),
  otp: z.string().regex(/^\d{6}$/, "Enter a valid 6-digit code"),
});

const OTP_MAX_ATTEMPTS = 5;

function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const ipLimit = checkRateLimit(`mobile-app-verify-ip:${ip}`, 15, 10 * 60_000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many verification attempts." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } }
    );
  }

  try {
    const raw = await req.json().catch(() => null);
    const parsed = VerifyMobileOtpSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a valid mobile number and 6-digit code." }, { status: 400 });
    }

    const phone = normalizeIndianPhone(parsed.data.phone);
    if (!/^[6-9]\d{9}$/.test(phone)) {
      return NextResponse.json({ error: "Invalid mobile number." }, { status: 400 });
    }

    const { adminAuth, adminDb, isAdminConfigured } = await import("@/lib/firebaseAdmin");
    if (!isAdminConfigured()) {
      return NextResponse.json({ error: "Authentication backend unavailable." }, { status: 503 });
    }

    // Play Console reviewer sandbox (env-driven only; mints strictly read-only custom claim)
    const reviewerPhone = (process.env.PLAY_REVIEW_PHONE || "").replace(/\D/g, "").slice(-10);
    const reviewerOtp = (process.env.PLAY_REVIEW_OTP || "").trim();
    if (reviewerPhone && reviewerOtp && phone === reviewerPhone) {
      if (!timingSafeEqualStr(parsed.data.otp, reviewerOtp)) {
        return NextResponse.json({ error: "Invalid verification code." }, { status: 400 });
      }
      const customToken = await adminAuth().createCustomToken("play_reviewer_readonly", {
        reviewer: true,
        phone_number: `+91${phone}`,
      });
      return NextResponse.json({
        success: true,
        uid: "play_reviewer_readonly",
        reviewer: true,
        customToken,
      });
    }

    const db = adminDb();
    const docRef = db.collection("mobile_otps").doc(sha256Hex(`app:${phone}`));
    const candidateHash = hashOtp(`mobile-app:${phone}`, parsed.data.otp);

    const check = await db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists) {
        return { valid: false as const, error: "No active verification code. Request a new code." };
      }
      const d = snap.data() || {};
      if (Date.now() > Number(d.expiresAtMs || 0)) {
        tx.delete(docRef);
        return { valid: false as const, error: "Verification code expired. Request a new code." };
      }
      const attempts = Number(d.attempts || 0);
      if (attempts >= OTP_MAX_ATTEMPTS) {
        tx.delete(docRef);
        return { valid: false as const, error: "Too many incorrect attempts. Request a new code." };
      }
      if (!timingSafeEqualStr(String(d.otpHash || ""), candidateHash)) {
        tx.set(docRef, { attempts: attempts + 1 }, { merge: true });
        return { valid: false as const, error: "Invalid verification code." };
      }
      tx.delete(docRef);
      return { valid: true as const };
    });

    if (!check.valid) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    const fbAuth = adminAuth();
    const e164 = `+91${phone}`;
    let userRecord;
    try {
      userRecord = await fbAuth.getUserByPhoneNumber(e164);
    } catch {
      userRecord = await fbAuth.createUser({
        phoneNumber: e164,
        displayName: "Member",
      });
    }

    const customToken = await fbAuth.createCustomToken(userRecord.uid, {
      phone_verified: true,
      auth_source: "server_otp",
    });

    return NextResponse.json({
      success: true,
      uid: userRecord.uid,
      reviewer: false,
      customToken,
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Verification failed. Please try again.") },
      { status: 500 }
    );
  }
}
