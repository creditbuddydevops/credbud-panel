import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { clearSessionCacheForUid, requirePermission } from "@/lib/auth";
import { recordAuditorEvent, revokeAllAuditorSessions } from "@/lib/auditor";
import { safeErrorMessage, sanitizeDocId, writeAuditLog } from "@/lib/security";

const AuditorPatchSchema = z.object({
  role: z.enum(["Admin", "Developer", "Support", "Viewer"]).optional(),
  status: z.enum(["active", "suspended", "revoked"]).optional(),
  department: z.string().max(80).optional(),
  notes: z.string().max(400).optional(),
  revokeSessions: z.boolean().optional(),
  reset2fa: z.boolean().optional(),
});

export async function GET(
  req: NextRequest,
  { params }: { params: { uid: string } }
) {
  const auth = await requirePermission("team:manage", req);
  if (auth.response) return auth.response;

  const uid = sanitizeDocId(params.uid);
  if (!uid) return NextResponse.json({ error: "Invalid member ID" }, { status: 400 });

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const db = adminDb();
    const [profileSnap, eventsSnap, sessionsSnap] = await Promise.all([
      db.collection("auditor").doc(uid).get(),
      db.collection("auditor").doc(uid).collection("events").orderBy("timestamp", "desc").limit(40).get(),
      db.collection("auditor_sessions").where("uid", "==", uid).where("revoked", "==", false).get(),
    ]);

    if (!profileSnap.exists) {
      return NextResponse.json({ error: "Auditor record not found" }, { status: 404 });
    }

    return NextResponse.json({
      data: {
        profile: { uid: profileSnap.id, ...profileSnap.data() },
        events: eventsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        sessions: sessionsSnap.docs.map((d) => {
          const s = d.data();
          return {
            id: d.id,
            method: s.method,
            ip: s.ip,
            userAgent: s.userAgent,
            createdAt: s.createdAt,
            expiresAt: s.expiresAt,
          };
        }),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load auditor details") },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { uid: string } }
) {
  const auth = await requirePermission("team:manage", req);
  if (auth.response) return auth.response;

  const uid = sanitizeDocId(params.uid);
  if (!uid) return NextResponse.json({ error: "Invalid member ID" }, { status: 400 });

  try {
    const raw = await req.json();
    const parsed = AuditorPatchSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const { adminAuth, adminDb } = await import("@/lib/firebaseAdmin");
    const db = adminDb();
    const fbAuth = adminAuth();
    const ref = db.collection("auditor").doc(uid);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Auditor not found" }, { status: 404 });
    }

    const before = snap.data() || {};
    const updates = parsed.data;
    const targetRole = String(before.role || "Viewer");

    // H-01 fix: enforce role hierarchy — only an Owner may modify an Owner account or assign Owner
    if (targetRole === "Owner" && auth.session.role !== "Owner") {
      return NextResponse.json(
        { error: "Forbidden: only an Owner can modify an Owner account." },
        { status: 403 }
      );
    }
    if ((updates.role as string | undefined) === "Owner" && auth.session.role !== "Owner") {
      return NextResponse.json(
        { error: "Forbidden: only an Owner can assign the Owner role." },
        { status: 403 }
      );
    }

    // Prevent Admin from locking themselves out or leaving zero active Admins
    const isSelf = uid === auth.session.uid;
    const demotingOrRemoving =
      (updates.role && updates.role !== "Admin" && (before.role === "Admin" || before.role === "Owner")) ||
      (updates.status && updates.status !== "active" && (before.role === "Admin" || before.role === "Owner"));

    if (isSelf && (updates.status && updates.status !== "active")) {
      return NextResponse.json({ error: "You cannot suspend or revoke your own Admin access." }, { status: 400 });
    }

    if (demotingOrRemoving) {
      const adminsSnap = await db.collection("auditor").where("status", "==", "active").get();
      const otherAdmins = adminsSnap.docs.filter(
        (d) => d.id !== uid && (d.data().role === "Admin" || d.data().role === "Owner")
      );
      if (otherAdmins.length === 0) {
        return NextResponse.json(
          { error: "At least one active Admin must remain on the dashboard." },
          { status: 400 }
        );
      }
    }

    const docPatch: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };
    if (updates.role) docPatch.role = updates.role;
    if (updates.status) docPatch.status = updates.status;
    if (updates.department !== undefined) docPatch.department = updates.department;
    if (updates.notes !== undefined) docPatch.notes = updates.notes;

    if (updates.reset2fa) {
      await db.collection("auditor_secrets").doc(uid).delete().catch(() => {});
      docPatch.mfa = {
        enrolled: false,
        totpEnabled: false,
        emailOtpEnabled: Boolean(before.email),
        mobileOtpEnabled: false,
        backupCodesRemaining: 0,
      };
      await revokeAllAuditorSessions(uid);
      await recordAuditorEvent(uid, {
        type: "mfa.reset",
        summary: `2-step verification reset by ${auth.session.email}`,
      });
    }

    await ref.set(docPatch, { merge: true });
    clearSessionCacheForUid(uid);

    // Sync Firebase Auth custom claims immediately
    if (updates.role || updates.status) {
      const userRecord = await fbAuth.getUser(uid).catch(() => null);
      if (userRecord) {
        const nextStatus = updates.status || String(before.status || "active");
        const nextRole = updates.role || String(before.role || "Viewer");
        const existingClaims = { ...(userRecord.customClaims || {}) };
        if (nextStatus === "revoked" || nextStatus === "suspended") {
          delete existingClaims.admin;
          existingClaims.role = nextRole;
          await fbAuth.setCustomUserClaims(uid, existingClaims);
        } else {
          await fbAuth.setCustomUserClaims(uid, {
            ...existingClaims,
            admin: true,
            role: nextRole,
          });
        }
      }
    }

    let revokedCount = 0;
    if (updates.revokeSessions || updates.status === "suspended" || updates.status === "revoked") {
      revokedCount = await revokeAllAuditorSessions(uid);
      await fbAuth.revokeRefreshTokens(uid).catch(() => {});
      await recordAuditorEvent(uid, {
        type: "sessions.revoked",
        summary: `All sessions revoked by ${auth.session.email}`,
      });
    }

    await writeAuditLog({
      actor: auth.session,
      action: "team.auditor_update",
      target: `auditor:${uid}`,
      summary: `Updated auditor ${before.email || uid}`,
      before: { role: before.role, status: before.status },
      after: { ...updates, revokedSessionsCount: revokedCount },
      req,
    });

    const targetEmail = String(before.email || "");
    if (updates.role || updates.status || updates.reset2fa) {
      const { sendAlertEmailToRoles, sendDirectEmail } = await import("@/lib/emailNotifier");
      const { deleteCached } = await import("@/lib/cache");
      deleteCached("email:active_auditors");

      const changeSummary = [
        updates.role && updates.role !== before.role ? `Role: ${before.role} -> ${updates.role}` : "",
        updates.status && updates.status !== before.status ? `Status: ${before.status} -> ${updates.status}` : "",
        updates.reset2fa ? "2-step verification was reset (re-enrollment required on next sign-in)" : "",
      ]
        .filter(Boolean)
        .join("; ");

      if (targetEmail && changeSummary) {
        void sendDirectEmail({
          to: targetEmail,
          severity: updates.status === "suspended" || updates.status === "revoked" ? "warning" : "info",
          subject: "[Creditbuddy Control] Your access settings were updated",
          heading: "Your dashboard account was updated",
          summary: changeSummary,
          details: [
            { label: "Updated by", value: auth.session.email },
            { label: "Active role", value: String(updates.role || before.role || "Viewer") },
            { label: "Status", value: String(updates.status || before.status || "active") },
          ],
          ctaLabel: "Open dashboard",
          ctaPath: "/settings",
        });
      }

      if (updates.status === "suspended" || updates.status === "revoked" || updates.reset2fa) {
        void sendAlertEmailToRoles({
          roles: ["Owner", "Admin"],
          excludeEmails: [auth.session.email],
          severity: "warning",
          subject: `[Security] Auditor updated: ${targetEmail || uid}`,
          heading: "Team access security change",
          summary: changeSummary,
          details: [
            { label: "Member", value: targetEmail || uid },
            { label: "Changed by", value: auth.session.email },
            { label: "Sessions revoked", value: String(revokedCount) },
          ],
          ctaLabel: "View team directory",
          ctaPath: "/team",
        });
      }
    }

    return NextResponse.json({ success: true, revokedSessionsCount: revokedCount });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to update auditor member") },
      { status: 500 }
    );
  }
}
