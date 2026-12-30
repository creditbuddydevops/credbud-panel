import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { MFA_COOKIE_NAME, recordAuditorEvent } from "@/lib/auditor";
import { sha256Hex } from "@/lib/mfaCrypto";
import {
  checkRateLimit,
  getClientIp,
  safeErrorMessage,
  timingSafeEqualStr,
  verifySameOrigin,
  writeAuditLog,
} from "@/lib/security";

const AcceptInviteSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, "Invalid invite token"),
  idToken: z.string().min(50).max(16384),
});

const FIVE_DAYS_MS = 1000 * 60 * 60 * 24 * 5;

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(`invite-accept:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many attempts. Try again shortly." }, { status: 429 });
  }

  try {
    const raw = await req.json();
    const parsed = AcceptInviteSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid invite acceptance payload" }, { status: 400 });
    }

    const { adminAuth, adminDb } = await import("@/lib/firebaseAdmin");
    const fbAuth = adminAuth();
    const db = adminDb();

    const decoded = await fbAuth.verifyIdToken(parsed.data.idToken, true);
    if (decoded.email_verified !== true) {
      return NextResponse.json(
        { error: "Please verify your email address (or continue with Google) before accepting this invitation." },
        { status: 403 }
      );
    }

    const tokenHash = sha256Hex(parsed.data.token);
    const inviteRef = db.collection("auditor_invites").doc(tokenHash);
    const signedInEmail = String(decoded.email || "").trim().toLowerCase();
    const now = new Date().toISOString();
    const ua = (req.headers.get("user-agent") || "").slice(0, 200);

    // H-02 fix: atomically validate and claim the single-use invitation inside a Firestore transaction
    const txClaim = await db.runTransaction(async (tx) => {
      const inviteSnap = await tx.get(inviteRef);
      if (!inviteSnap.exists) {
        return { ok: false as const, status: 404, error: "Invitation not found" };
      }

      const invite = inviteSnap.data() || {};
      if (invite.status !== "pending") {
        return { ok: false as const, status: 410, error: `Invitation is already ${invite.status}` };
      }
      if (invite.expiresAt && new Date(String(invite.expiresAt)).getTime() <= Date.now()) {
        tx.set(inviteRef, { status: "expired" }, { merge: true });
        return { ok: false as const, status: 410, error: "Invitation has expired" };
      }

      const invitedEmail = String(invite.email || "").trim().toLowerCase();
      if (!signedInEmail || !timingSafeEqualStr(signedInEmail, invitedEmail)) {
        return {
          ok: false as const,
          status: 403,
          error: "Sign in with the exact email address that was invited.",
        };
      }

      tx.set(
        inviteRef,
        {
          status: "accepted",
          usedAt: now,
          usedByUid: decoded.uid,
        },
        { merge: true }
      );
      return { ok: true as const, invite };
    });

    if (!txClaim.ok) {
      return NextResponse.json({ error: txClaim.error }, { status: txClaim.status });
    }

    const invite = txClaim.invite;
    const assignedRole = String(invite.role || "Viewer");

    // Grant Firebase custom claim + create authoritative `auditor/{uid}` profile
    const existingRecord = await fbAuth.getUser(decoded.uid);
    await fbAuth.setCustomUserClaims(decoded.uid, {
      ...(existingRecord.customClaims || {}),
      admin: true,
      role: assignedRole,
    });

    const invitePhone = String(invite.phone || "").replace(/\D/g, "").slice(-10);
    const hasValidInvitePhone = /^[6-9]\d{9}$/.test(invitePhone);

    await db.collection("auditor").doc(decoded.uid).set(
      {
        uid: decoded.uid,
        email: signedInEmail,
        displayName: invite.displayName || decoded.name || signedInEmail.split("@")[0],
        role: assignedRole,
        status: "active",
        phone: hasValidInvitePhone ? invitePhone : "",
        department: invite.department || "",
        invitedByUid: invite.invitedByUid || "",
        invitedByEmail: invite.invitedByEmail || "",
        invitedAt: invite.createdAt || now,
        joinedAt: now,
        lastLoginAt: now,
        lastSeenAt: now,
        lastIp: ip,
        lastUserAgent: ua,
        loginCount: 1,
        mfaRequired: true,
        mfa: {
          enrolled: false,
          totpEnabled: false,
          emailOtpEnabled: true,
          mobileOtpEnabled: false,
          backupCodesRemaining: 0,
        },
        updatedAt: now,
      },
      { merge: true }
    );

    if (hasValidInvitePhone) {
      await db.collection("auditor_secrets").doc(decoded.uid).set(
        { mobilePhone: invitePhone, mobileOtpEnabled: false },
        { merge: true }
      );
    }

    const { deleteCached } = await import("@/lib/cache");
    deleteCached("email:active_auditors");

    await recordAuditorEvent(decoded.uid, {
      type: "invite.accepted",
      summary: `Joined dashboard as ${assignedRole} via invite from ${invite.invitedByEmail}`,
      ip,
      userAgent: ua,
    });

    await writeAuditLog({
      actor: { uid: decoded.uid, email: signedInEmail, role: assignedRole as any },
      action: "team.invite_accepted",
      target: `auditor:${decoded.uid}`,
      summary: `Accepted invite from ${invite.invitedByEmail} as ${assignedRole}`,
      req,
    });

    const sessionCookie = await fbAuth.createSessionCookie(parsed.data.idToken, {
      expiresIn: FIVE_DAYS_MS,
    });

    const response = NextResponse.json({
      success: true,
      redirectTo: "/verify-2fa",
    });
    response.cookies.set("__session", sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: FIVE_DAYS_MS / 1000,
      path: "/",
    });
    response.cookies.set(MFA_COOKIE_NAME, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 0,
      path: "/",
    });
    return response;
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Could not accept invitation") },
      { status: 500 }
    );
  }
}
