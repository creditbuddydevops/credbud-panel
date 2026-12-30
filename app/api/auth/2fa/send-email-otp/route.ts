import { NextRequest, NextResponse } from "next/server";
import { requirePrimarySession } from "@/lib/auth";
import {
  createOtpChallenge,
  isEmailOtpConfigured,
  sendEmailViaResend,
} from "@/lib/auditor";
import { maskPii } from "@/lib/rbac";
import { checkRateLimit, safeErrorMessage } from "@/lib/security";

export async function POST(req: NextRequest) {
  const auth = await requirePrimarySession(req);
  if (auth.response) return auth.response;

  if (!isEmailOtpConfigured()) {
    return NextResponse.json(
      {
        error:
          "Email 2FA delivery is not configured yet. Add RESEND_API_KEY and RESEND_FROM_EMAIL in .env.local, or use Authenticator App / WhatsApp OTP.",
      },
      { status: 503 }
    );
  }

  if (!auth.session.email) {
    return NextResponse.json({ error: "No email address associated with this account" }, { status: 400 });
  }

  const rl = checkRateLimit(`email-otp-send:${auth.session.uid}`, 4, 10 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many email codes requested. Wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const challenge = await createOtpChallenge({
      uid: auth.session.uid,
      purpose: "email_2fa",
      target: auth.session.email,
    });

    if (!challenge.ok || !challenge.code) {
      return NextResponse.json({ error: challenge.message || "Could not create code" }, { status: 429 });
    }

    const delivery = await sendEmailViaResend({
      to: auth.session.email,
      subject: "Creditbuddy Control — Your 2-step verification code",
      text: `Your 6-digit verification code is ${challenge.code}. It expires in 10 minutes. If you did not request this, contact your Admin immediately.`,
      html: `<div style="font-family:sans-serif;max-width:460px;padding:24px;border:1px solid #e5e5e5;border-radius:12px;"><h2 style="margin:0 0 8px;">Creditbuddy Control</h2><p style="color:#555;font-size:14px;">Enter this 6-digit code to finish signing in. It expires in 10 minutes.</p><div style="font-family:monospace;font-size:32px;font-weight:700;letter-spacing:6px;padding:16px;background:#181818;color:#D8FF54;border-radius:10px;text-align:center;margin:16px 0;">${challenge.code}</div><p style="color:#777;font-size:12px;">If you did not attempt to sign in, change your password and notify an Admin immediately.</p></div>`,
    });

    if (!delivery.sent) {
      return NextResponse.json({ error: delivery.message }, { status: 502 });
    }

    return NextResponse.json({
      success: true,
      message: `Verification code emailed to ${maskPii(auth.session.email)}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to dispatch email verification code") },
      { status: 500 }
    );
  }
}
