import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePrimarySession, requireSession } from "@/lib/auth";
import { MFA_COOKIE_NAME, MFA_SESSION_TTL_MS, createMfaSession } from "@/lib/auditor";
import { decryptSecret, generateBackupCodes, hashBackupCode } from "@/lib/mfaCrypto";
import { verifyTotpToken } from "@/lib/totp";
import { checkRateLimit, safeErrorMessage, writeAuditLog } from "@/lib/security";

const VerifyTotpSchema = z.object({
  token: z.string().regex(/^\d{6}$/, "Enter the 6-digit authenticator code"),
  mode: z.enum(["verify", "enroll"]).optional(),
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
    const [snap, auditorSnap] = await Promise.all([
      secretRef.get(),
      db.collection("auditor").doc(auth.session.uid).get(),
    ]);
    const d = snap.data() || {};
    const auditorMfa = auditorSnap.data()?.mfa || {};

    const requestedMode = parsed.data.mode;
    const hasEnrolled = Boolean(d.totpEnabled && d.encTotpSecret);
    const hasAnyEnrolledMfa =
      hasEnrolled ||
      Boolean(auditorMfa.enrolled && (auditorMfa.totpEnabled || auditorMfa.mobileOtpEnabled || auditorMfa.emailOtpEnabled));
    const hasPending = Boolean(d.encPendingTotpSecret);

    let isPendingEnrollment = false;
    let encrypted = "";

    if (requestedMode === "enroll") {
      // C-01 fix: block re-enrollment overwrite from Step-1-only session once any MFA method is active
      if (hasAnyEnrolledMfa) {
        const mfaAuth = await requireSession(req);
        if (mfaAuth.response) {
          return NextResponse.json(
            { error: "2-step verification is already enrolled. Verify with your existing method or ask an Admin to reset 2FA." },
            { status: 403 }
          );
        }
      }
      if (!hasPending) {
        return NextResponse.json(
          { error: "Authenticator setup has expired. Start setup again." },
          { status: 400 }
        );
      }
      isPendingEnrollment = true;
      encrypted = String(d.encPendingTotpSecret);
    } else if (requestedMode === "verify") {
      if (!hasEnrolled) {
        return NextResponse.json(
          { error: "Authenticator app is not enrolled yet. Start setup first." },
          { status: 400 }
        );
      }
      encrypted = String(d.encTotpSecret);
    } else if (hasEnrolled) {
      // Backwards-compatible default: prefer already-enrolled secret so a stale pending setup cannot lock out users
      encrypted = String(d.encTotpSecret);
    } else if (hasPending) {
      isPendingEnrollment = true;
      encrypted = String(d.encPendingTotpSecret);
    }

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

    // M-04 fix: atomically reject TOTP replay inside the same 30-second step window
    const currentStep = Math.floor(Date.now() / 30_000);
    const replayCheck = await db.runTransaction(async (tx) => {
      const freshSnap = await tx.get(secretRef);
      const freshData = freshSnap.data() || {};
      if (!isPendingEnrollment && Number(freshData.lastTotpStep || 0) >= currentStep) {
        return { replayed: true };
      }
      const patch: Record<string, unknown> = { lastTotpStep: currentStep };
      if (!isPendingEnrollment && freshData.encPendingTotpSecret) {
        patch.encPendingTotpSecret = null;
      }
      tx.set(secretRef, patch, { merge: true });
      return { replayed: false };
    });

    if (replayCheck.replayed) {
      return NextResponse.json(
        { error: "This code was already used. Wait for the next 30-second code." },
        { status: 400 }
      );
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
