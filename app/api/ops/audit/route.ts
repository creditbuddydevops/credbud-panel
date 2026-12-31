import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { clearSessionCacheForUid, requirePermission } from "@/lib/auth";
import { safeErrorMessage, writeAuditLog } from "@/lib/security";

export const dynamic = "force-dynamic";

const RevokeSchema = z.object({
  action: z.literal("revoke_all_sessions"),
  includeSelf: z.boolean().default(false),
});

export async function GET(req: NextRequest) {
  const auth = await requirePermission("team:manage", req);
  if (auth.response) return auth.response;

  try {
    const { adminDb, isAdminConfigured } = await import("@/lib/firebaseAdmin");
    if (!isAdminConfigured()) {
      return NextResponse.json({
        data: { logs: [], activeAuditorCount: 0, activeSessionCount: 0 },
      });
    }

    const db = adminDb();
    const [logsSnap, auditorsSnap, activeSessionsSnap] = await Promise.all([
      db.collection("admin_audit").orderBy("timestamp", "desc").limit(150).get(),
      db.collection("auditor").where("status", "==", "active").count().get().catch(() => null),
      db.collection("auditor_sessions").where("revoked", "==", false).count().get().catch(() => null),
    ]);

    const logs = logsSnap.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .sort((a: any, b: any) => String(b.timestamp || "").localeCompare(String(a.timestamp || "")));

    return NextResponse.json({
      data: {
        logs,
        activeAuditorCount: auditorsSnap ? auditorsSnap.data().count : 0,
        activeSessionCount: activeSessionsSnap ? activeSessionsSnap.data().count : 0,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load audit logs") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requirePermission("team:manage", req);
  if (auth.response) return auth.response;

  try {
    const raw = await req.json();
    const parsed = RevokeSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const { adminAuth, adminDb } = await import("@/lib/firebaseAdmin");
    const db = adminDb();
    const now = new Date().toISOString();

    const sessionsSnap = await db.collection("auditor_sessions").where("revoked", "==", false).get();
    const affectedUids = new Set<string>();
    let revokedSessions = 0;

    const batch = db.batch();
    sessionsSnap.docs.forEach((doc) => {
      const data = doc.data();
      const uid = String(data.uid || "");
      if (!parsed.data.includeSelf && uid === auth.session.uid) return;
      batch.set(
        doc.ref,
        { revoked: true, revokedAt: now, revokedBy: auth.session.email },
        { merge: true }
      );
      if (uid) affectedUids.add(uid);
      revokedSessions += 1;
    });

    if (revokedSessions > 0) {
      await batch.commit();
    }

    await Promise.all(
      Array.from(affectedUids).map(async (uid) => {
        clearSessionCacheForUid(uid);
        await adminAuth().revokeRefreshTokens(uid).catch(() => {});
      })
    );

    await writeAuditLog({
      actor: auth.session,
      action: "security.sessions.revoke_all",
      target: "auditor_sessions/*",
      summary: `Revoked ${revokedSessions} active MFA session(s) across ${affectedUids.size} auditor(s)`,
      after: { revokedSessions, affectedCount: affectedUids.size, includeSelf: parsed.data.includeSelf },
      req,
    });

    const { sendAlertEmailToRoles } = await import("@/lib/emailNotifier");
    void sendAlertEmailToRoles({
      roles: ["Owner", "Admin"],
      severity: "warning",
      subject: "[Security] Emergency session revocation executed",
      heading: "Active dashboard sessions were revoked",
      summary: "An administrator triggered emergency revocation of active 2FA sessions. Affected members must sign in and verify 2FA again.",
      details: [
        { label: "Initiated by", value: auth.session.email },
        { label: "Sessions revoked", value: String(revokedSessions) },
        { label: "Users affected", value: String(affectedUids.size) },
      ],
      ctaLabel: "Review audit trail",
      ctaPath: "/audit",
    });

    return NextResponse.json({
      success: true,
      revokedSessions,
      affectedUsers: affectedUids.size,
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to revoke sessions") },
      { status: 500 }
    );
  }
}
