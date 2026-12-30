import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePrimarySession } from "@/lib/auth";
import {
  MFA_COOKIE_NAME,
  MFA_SESSION_TTL_MS,
  createMfaSession,
  verifyOtpChallenge,
} from "@/lib/auditor";
import { checkRateLimit, safeErrorMessage, writeAuditLog } from "@/lib/security";

const VerifyEmailSchema = z.object({
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit email code"),
});

export async function POST(req: NextRequest) {
  const auth = await requirePrimarySession(req);
  if (auth.response) return auth.response;

  const rl = checkRateLimit(`email-otp-verify:${auth.session.uid}`, 8, 5 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many verification attempts." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const raw = await req.json();
    const parsed = VerifyEmailSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a valid 6-digit code" }, { status: 400 });
    }

    const result = await verifyOtpChallenge({
      uid: auth.session.uid,
      purpose: "email_2fa",
      code: parsed.data.code,
    });

    if (!result.valid) {
      return NextResponse.json({ error: result.message }, { status: 400 });
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    await adminDb().collection("auditor").doc(auth.session.uid).set(
      { mfa: { enrolled: true, emailOtpEnabled: true }, updatedAt: new Date().toISOString() },
      { merge: true }
    );

    const mfaSession = await createMfaSession({
      uid: auth.session.uid,
      email: auth.session.email,
      role: auth.session.role,
      method: "email",
      req,
    });

    await writeAuditLog({
      actor: auth.session,
      action: "auth.2fa_email_verified",
      target: `auditor:${auth.session.uid}`,
      summary: "Verified email 2-step code",
      req,
    });

    const response = NextResponse.json({ success: true, message: "Email 2FA verified." });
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
      { error: safeErrorMessage(err, "Email verification failed") },
      { status: 500 }
    );
  }
}
