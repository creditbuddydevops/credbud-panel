import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import {
  INVITE_TTL_MS,
  getInviteBaseUrl,
  isEmailOtpConfigured,
  sendEmailViaResend,
} from "@/lib/auditor";
import { generateTokenHex, sha256Hex } from "@/lib/mfaCrypto";
import { checkRateLimit, safeErrorMessage, sanitizeText, writeAuditLog } from "@/lib/security";

const InviteCreateSchema = z.object({
  email: z.string().email("Enter a valid email address").max(160),
  displayName: z.string().min(2).max(100),
  role: z.enum(["Admin", "Developer", "Support", "Viewer"]),
  department: z.string().max(80).optional().default(""),
  phone: z.string().max(16).optional().default(""),
  mfaRequired: z.boolean().default(true),
});

export async function GET(req: NextRequest) {
  const auth = await requirePermission("team:manage", req);
  if (auth.response) return auth.response;

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const db = adminDb();
    const [auditorsSnap, invitesSnap, sessionsSnap] = await Promise.all([
      db.collection("auditor").orderBy("updatedAt", "desc").get(),
      db.collection("auditor_invites").where("status", "==", "pending").get(),
      db.collection("auditor_sessions").where("revoked", "==", false).get(),
    ]);

    const activeSessionsByUid = new Map<string, number>();
    sessionsSnap.docs.forEach((d) => {
      const uid = String(d.data().uid || "");
      if (uid) activeSessionsByUid.set(uid, (activeSessionsByUid.get(uid) || 0) + 1);
    });

    const auditors = auditorsSnap.docs.map((d) => ({
      uid: d.id,
      ...d.data(),
      activeSessions: activeSessionsByUid.get(d.id) || 0,
    }));

    const invites = invitesSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          email: data.email,
          displayName: data.displayName,
          role: data.role,
          department: data.department || "",
          invitedByEmail: data.invitedByEmail || "",
          createdAt: data.createdAt,
          expiresAt: data.expiresAt,
          status: data.status,
        };
      })
      .filter((i) => !i.expiresAt || new Date(i.expiresAt).getTime() > Date.now());

    return NextResponse.json({
      data: {
        auditors,
        invites,
        emailDeliveryAvailable: isEmailOtpConfigured(),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load auditor directory") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requirePermission("team:manage", req);
  if (auth.response) return auth.response;

  const rl = checkRateLimit(`team-invite-create:${auth.session.uid}`, 10, 60 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Invite rate limit reached. Wait before sending more invitations." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const raw = await req.json();
    const parsed = InviteCreateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const displayName = sanitizeText(parsed.data.displayName, 100);
    const token = generateTokenHex(32);
    const tokenHash = sha256Hex(token);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + INVITE_TTL_MS).toISOString();

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const db = adminDb();

    await db.collection("auditor_invites").doc(tokenHash).set({
      email,
      displayName,
      role: parsed.data.role,
      department: sanitizeText(parsed.data.department || "", 80),
      phone: parsed.data.phone.replace(/\D/g, "").slice(-10),
      mfaRequired: parsed.data.mfaRequired,
      invitedByUid: auth.session.uid,
      invitedByEmail: auth.session.email,
      createdAt: now.toISOString(),
      expiresAt,
      status: "pending",
    });

    const baseUrl = getInviteBaseUrl(req);
    const inviteUrl = `${baseUrl}/invite?token=${encodeURIComponent(token)}`;

    let emailSent = false;
    if (isEmailOtpConfigured()) {
      const { buildCreditbuddyEmail } = await import("@/lib/emailNotifier");
      const { html, text } = buildCreditbuddyEmail({
        severity: "info",
        heading: "You are invited to Creditbuddy Control",
        summary: `${auth.session.email} invited you as ${parsed.data.role}. Mandatory 2-step verification is required on first sign-in.`,
        details: [
          { label: "Role", value: parsed.data.role },
          { label: "Email", value: email },
          { label: "Expires", value: "48 hours (single-use)" },
        ],
        ctaLabel: "Accept invitation",
        ctaPath: `/invite?token=${encodeURIComponent(token)}`,
      });
      const delivery = await sendEmailViaResend({
        to: email,
        subject: "You're invited to Creditbuddy Control",
        text,
        html,
      });
      emailSent = delivery.sent;
    }

    await writeAuditLog({
      actor: auth.session,
      action: "team.invite_created",
      target: `auditor_invites:${email}`,
      summary: `Invited ${email} as ${parsed.data.role} (emailSent=${emailSent})`,
      after: { email, role: parsed.data.role, expiresAt },
      req,
    });

    return NextResponse.json(
      {
        data: {
          inviteId: tokenHash,
          inviteUrl,
          email,
          role: parsed.data.role,
          expiresAt,
          emailSent,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to create invite") },
      { status: 500 }
    );
  }
}
