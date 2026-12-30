import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withCache } from "@/lib/cache";
import { hasPermission } from "@/lib/rbac";
import { isEmailOtpConfigured } from "@/lib/auditor";
import { timestampToISO } from "@/lib/timeUtils";
import { safeErrorMessage } from "@/lib/security";

export type AlertSeverity = "critical" | "warning" | "info";

export interface SystemAlertItem {
  id: string;
  fingerprint: string;
  severity: AlertSeverity;
  category: "control" | "crashes" | "errors" | "complaints" | "incidents" | "config";
  title: string;
  detail: string;
  href: string;
  count?: number;
  timestamp: string;
}

export interface SystemAlertsPayload {
  alerts: SystemAlertItem[];
  counts: {
    critical: number;
    warning: number;
    info: number;
    unresolvedIssues: number;
    openComplaints: number;
    fatal24h: number;
    errorSpike1h: number;
    activeIncidents: number;
  };
  checkedAt: string;
}

export async function GET(req: NextRequest) {
  const auth = await requireSession(req);
  if (auth.response) return auth.response;

  const fresh = req.nextUrl.searchParams.get("fresh") === "1";
  const role = auth.session.role;
  const canControl = hasPermission(role, "control:read");
  const canErrors = hasPermission(role, "errors:read");
  const canComplaints = hasPermission(role, "complaints:read");
  const canAlerts = hasPermission(role, "alerts:read");
  const canSettings = hasPermission(role, "settings:manage");

  const cacheKey = `notifications:feed:${role}`;

  try {
    const data = await withCache<SystemAlertsPayload>(
      cacheKey,
      15_000,
      async () => {
        const { adminDb, isAdminConfigured } = await import("@/lib/firebaseAdmin");
        const now = new Date();
        const nowIso = now.toISOString();
        const alerts: SystemAlertItem[] = [];

        if (!isAdminConfigured()) {
          alerts.push({
            id: "admin-unconfigured",
            fingerprint: "admin-unconfigured",
            severity: "critical",
            category: "config",
            title: "Firebase Admin credentials missing",
            detail: "Configure service account credentials in .env.local to enable live telemetry.",
            href: "/settings",
            timestamp: nowIso,
          });
          return {
            alerts,
            counts: {
              critical: 1,
              warning: 0,
              info: 0,
              unresolvedIssues: 0,
              openComplaints: 0,
              fatal24h: 0,
              errorSpike1h: 0,
              activeIncidents: 0,
            },
            checkedAt: nowIso,
          };
        }

        const db = adminDb();
        const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

        const [
          appConfigSnap,
          fatalCountSnap,
          latestFatalSnap,
          errorSpikeSnap,
          unresolvedIssuesSnap,
          openComplaintsSnap,
          urgentComplaintsSnap,
          latestComplaintSnap,
          activeIncidentsSnap,
        ] = await Promise.all([
          canControl
            ? db.collection("app_config").doc("global").get().catch(() => null)
            : Promise.resolve(null),
          canErrors
            ? db
                .collection("app_logs")
                .where("level", "==", "FATAL")
                .where("timestamp", ">=", oneDayAgo)
                .count()
                .get()
                .catch(() => null)
            : Promise.resolve(null),
          canErrors
            ? db
                .collection("app_logs")
                .where("level", "==", "FATAL")
                .where("timestamp", ">=", oneDayAgo)
                .orderBy("timestamp", "desc")
                .select("message", "exception", "timestamp")
                .limit(1)
                .get()
                .catch(() => null)
            : Promise.resolve(null),
          canErrors
            ? db
                .collection("app_logs")
                .where("level", "in", ["ERROR", "FATAL"])
                .where("timestamp", ">=", oneHourAgo)
                .count()
                .get()
                .catch(() => null)
            : Promise.resolve(null),
          canErrors
            ? db
                .collection("issues")
                .where("status", "==", "unresolved")
                .count()
                .get()
                .catch(() => null)
            : Promise.resolve(null),
          canComplaints
            ? db
                .collection("complaints")
                .where("status", "in", ["open", "in_progress"])
                .count()
                .get()
                .catch(() => null)
            : Promise.resolve(null),
          canComplaints
            ? db
                .collection("complaints")
                .where("status", "in", ["open", "in_progress"])
                .where("priority", "==", "urgent")
                .count()
                .get()
                .catch(() => null)
            : Promise.resolve(null),
          canComplaints
            ? db
                .collection("complaints")
                .orderBy("createdAt", "desc")
                .select("subject", "createdAt", "priority", "status")
                .limit(50)
                .get()
                .catch(() => null)
            : Promise.resolve(null),
          canAlerts
            ? db
                .collection("incidents")
                .where("status", "in", [
                  "investigating",
                  "identified",
                  "monitoring",
                  "Investigating",
                  "Identified",
                  "Monitoring",
                ])
                .count()
                .get()
                .catch(() => null)
            : Promise.resolve(null),
        ]);

        const maintenanceActive = Boolean(appConfigSnap?.data()?.maintenanceMode);
        if (maintenanceActive) {
          alerts.push({
            id: "maintenance-mode",
            fingerprint: "maintenance-mode:on",
            severity: "critical",
            category: "control",
            title: "Maintenance mode is active",
            detail: "Android users are currently blocked by the maintenance screen.",
            href: "/control/events",
            timestamp: String(appConfigSnap?.data()?.updatedAt || nowIso),
          });
        }

        const fatal24h = fatalCountSnap ? fatalCountSnap.data().count : 0;
        if (fatal24h > 0) {
          const latestDoc = latestFatalSnap && !latestFatalSnap.empty ? latestFatalSnap.docs[0].data() : null;
          const summary = latestDoc?.exception || latestDoc?.message?.split("\n")[0] || "Check crash traces in Errors";
          alerts.push({
            id: "fatal-crashes-24h",
            fingerprint: `fatal-crashes-24h:${fatal24h}`,
            severity: "critical",
            category: "crashes",
            title: `${fatal24h} fatal ${fatal24h === 1 ? "crash" : "crashes"} in the last 24h`,
            detail: String(summary).slice(0, 120),
            href: "/errors",
            count: fatal24h,
            timestamp: latestDoc?.timestamp ? timestampToISO(latestDoc.timestamp) : nowIso,
          });
        }

        const activeIncidents = activeIncidentsSnap ? activeIncidentsSnap.data().count : 0;
        if (activeIncidents > 0) {
          alerts.push({
            id: "active-incidents",
            fingerprint: `active-incidents:${activeIncidents}`,
            severity: "critical",
            category: "incidents",
            title: `${activeIncidents} active ${activeIncidents === 1 ? "incident" : "incidents"} open`,
            detail: "Open Incidents to post status updates or mark resolved.",
            href: "/incidents",
            count: activeIncidents,
            timestamp: nowIso,
          });
        }

        const errorSpike1h = errorSpikeSnap ? errorSpikeSnap.data().count : 0;
        if (errorSpike1h >= 5) {
          alerts.push({
            id: "error-spike-1h",
            fingerprint: `error-spike-1h:${Math.floor(errorSpike1h / 5) * 5}`,
            severity: errorSpike1h >= 25 ? "critical" : "warning",
            category: "errors",
            title: `Error spike: ${errorSpike1h} events in the last hour`,
            detail: "Inspect recent error and fatal entries in the log explorer.",
            href: "/logs",
            count: errorSpike1h,
            timestamp: nowIso,
          });
        }

        const unresolvedIssues = unresolvedIssuesSnap ? unresolvedIssuesSnap.data().count : 0;
        if (unresolvedIssues > 0) {
          alerts.push({
            id: "unresolved-issues",
            fingerprint: `unresolved-issues:${unresolvedIssues}`,
            severity: "warning",
            category: "crashes",
            title: `${unresolvedIssues} unresolved crash ${unresolvedIssues === 1 ? "issue" : "issues"}`,
            detail: "Review stack traces, affected devices, and mark resolved.",
            href: "/errors",
            count: unresolvedIssues,
            timestamp: nowIso,
          });
        }

        const openComplaints = openComplaintsSnap ? openComplaintsSnap.data().count : 0;
        const urgentComplaints = urgentComplaintsSnap ? urgentComplaintsSnap.data().count : 0;
        if (openComplaints > 0) {
          const latestOpenDoc = latestComplaintSnap
            ? latestComplaintSnap.docs.find((d) => {
                const st = String(d.data().status || "");
                return st === "open" || st === "in_progress";
              })
            : undefined;
          const latestTicket = latestOpenDoc ? latestOpenDoc.data() : null;
          alerts.push({
            id: "open-complaints",
            fingerprint: `open-complaints:${openComplaints}:${urgentComplaints}`,
            severity: urgentComplaints > 0 ? "critical" : "warning",
            category: "complaints",
            title:
              urgentComplaints > 0
                ? `${urgentComplaints} urgent (${openComplaints} total) complaints waiting`
                : `${openComplaints} open ${openComplaints === 1 ? "complaint" : "complaints"} awaiting reply`,
            detail: latestTicket?.subject
              ? `Latest: ${String(latestTicket.subject).slice(0, 100)}`
              : "Reply directly in the complaints inbox.",
            href: "/control/complaints",
            count: openComplaints,
            timestamp: latestTicket?.createdAt ? String(latestTicket.createdAt) : nowIso,
          });
        }

        if (canSettings) {
          if (!process.env.RENFLAIR_API_KEY) {
            alerts.push({
              id: "cfg-whatsapp-otp",
              fingerprint: "cfg-whatsapp-otp:missing",
              severity: "warning",
              category: "config",
              title: "WhatsApp OTP gateway not configured",
              detail: "Set RENFLAIR_API_KEY in server env to enable WhatsApp 2FA.",
              href: "/settings",
              timestamp: nowIso,
            });
          }
          if (!isEmailOtpConfigured()) {
            alerts.push({
              id: "cfg-email-otp",
              fingerprint: "cfg-email-otp:missing",
              severity: "info",
              category: "config",
              title: "Email OTP and invites disabled",
              detail: "Set RESEND_API_KEY and RESEND_FROM_EMAIL to send email codes.",
              href: "/settings",
              timestamp: nowIso,
            });
          }
          if (!process.env.INGESTION_API_KEY || process.env.INGESTION_API_KEY.length < 16) {
            alerts.push({
              id: "cfg-ingest-key",
              fingerprint: "cfg-ingest-key:missing",
              severity: "warning",
              category: "config",
              title: "Telemetry ingestion key missing or weak",
              detail: "Configure INGESTION_API_KEY (min 16 chars) for mobile SDK ingest.",
              href: "/settings",
              timestamp: nowIso,
            });
          }
        }

        const severityOrder: Record<AlertSeverity, number> = {
          critical: 0,
          warning: 1,
          info: 2,
        };
        alerts.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

        return {
          alerts,
          counts: {
            critical: alerts.filter((a) => a.severity === "critical").length,
            warning: alerts.filter((a) => a.severity === "warning").length,
            info: alerts.filter((a) => a.severity === "info").length,
            unresolvedIssues,
            openComplaints,
            fatal24h,
            errorSpike1h,
            activeIncidents,
          },
          checkedAt: nowIso,
        };
      },
      fresh
    );

    return NextResponse.json({ data });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load notifications feed") },
      { status: 500 }
    );
  }
}
