import { isEmailOtpConfigured, sendEmailViaResend } from "./auditor";
import { withCache } from "./cache";
import type { AdminRole } from "@/types";

export type AlertSeverityTag = "critical" | "warning" | "info" | "resolved";

export interface EmailAlertDetail {
  label: string;
  value: string;
}

interface ActiveAuditorContact {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
}

const cooldownMap = new Map<string, number>();

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getBaseDashboardUrl(): string {
  const configured = process.env.NEXT_PUBLIC_DASHBOARD_URL?.trim().replace(/\/+$/, "");
  return configured || "https://panel.creditbuddy.org.in";
}

function shouldSendWithCooldown(key: string, cooldownMs: number): boolean {
  if (cooldownMs <= 0) return true;
  const now = Date.now();
  const prev = cooldownMap.get(key) || 0;
  if (now - prev < cooldownMs) return false;
  cooldownMap.set(key, now);
  if (cooldownMap.size > 500) {
    const oldestKey = cooldownMap.keys().next().value;
    if (oldestKey) cooldownMap.delete(oldestKey);
  }
  return true;
}

function severityAccent(severity: AlertSeverityTag): { badge: string; bg: string; fg: string } {
  switch (severity) {
    case "critical":
      return { badge: "CRITICAL", bg: "#FF4D4F", fg: "#141414" };
    case "warning":
      return { badge: "WARNING", bg: "#F5B82E", fg: "#141414" };
    case "resolved":
      return { badge: "RESOLVED", bg: "#D8FF54", fg: "#141414" };
    default:
      return { badge: "UPDATE", bg: "#C575F8", fg: "#141414" };
  }
}

export function buildCreditbuddyEmail(params: {
  severity: AlertSeverityTag;
  heading: string;
  summary: string;
  details: EmailAlertDetail[];
  ctaLabel?: string;
  ctaPath?: string;
}): { html: string; text: string } {
  const tone = severityAccent(params.severity);
  const baseUrl = getBaseDashboardUrl();
  const safePath = params.ctaPath && params.ctaPath.startsWith("/") ? params.ctaPath : "/";
  const ctaUrl = `${baseUrl}${safePath}`;
  const ctaLabel = params.ctaLabel || "Open dashboard";

  const rowsHtml = params.details
    .filter((d) => d.value !== "")
    .map(
      (d) =>
        `<tr><td style="padding:8px 12px 8px 0;color:#8E8E8A;font-size:12px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;white-space:nowrap;vertical-align:top;">${escapeHtml(
          d.label
        )}</td><td style="padding:8px 0;color:#F5F5F3;font-size:13px;vertical-align:top;word-break:break-word;">${escapeHtml(
          d.value
        )}</td></tr>`
    )
    .join("");

  const html = `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#141414;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#F5F5F3;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:560px;margin:0 auto;background:#1C1C1C;border:1px solid #2A2A2A;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="padding:20px 24px;border-bottom:1px solid #2A2A2A;">
        <span style="display:inline-block;padding:4px 10px;border-radius:6px;background:${tone.bg};color:${tone.fg};font-size:11px;font-weight:700;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:0.04em;">${tone.badge}</span>
        <span style="float:right;color:#8E8E8A;font-size:11px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">creditbuddy-main</span>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;">
        <h1 style="margin:0 0 8px;font-size:20px;line-height:1.25;color:#F5F5F3;">${escapeHtml(params.heading)}</h1>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#C4C4BE;">${escapeHtml(params.summary)}</p>
        ${
          rowsHtml
            ? `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-top:1px solid #2A2A2A;border-bottom:1px solid #2A2A2A;margin-bottom:20px;">${rowsHtml}</table>`
            : ""
        }
        <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#D8FF54;color:#141414;font-size:13px;font-weight:700;text-decoration:none;">${escapeHtml(ctaLabel)}</a>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 24px;border-top:1px solid #2A2A2A;font-size:11px;color:#8E8E8A;">
        Automated alert from Creditbuddy Control &middot; Do not reply directly to this address.
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines = [
    `[${tone.badge}] ${params.heading}`,
    "",
    params.summary,
    "",
    ...params.details.filter((d) => d.value !== "").map((d) => `${d.label}: ${d.value}`),
    "",
    `${ctaLabel}: ${ctaUrl}`,
  ];

  return { html, text: textLines.join("\n") };
}

async function getActiveAuditors(): Promise<ActiveAuditorContact[]> {
  return withCache<ActiveAuditorContact[]>(
    "email:active_auditors",
    60_000,
    async () => {
      const { adminDb, isAdminConfigured } = await import("./firebaseAdmin");
      if (!isAdminConfigured()) return [];
      const snap = await adminDb()
        .collection("auditor")
        .where("status", "==", "active")
        .select("email", "displayName", "role")
        .get();
      return snap.docs
        .map((d) => ({
          uid: d.id,
          email: String(d.data().email || "").trim().toLowerCase(),
          displayName: String(d.data().displayName || "Team Member"),
          role: String(d.data().role || "Viewer") as AdminRole,
        }))
        .filter((a) => a.email.includes("@"));
    }
  );
}

export async function sendAlertEmailToRoles(params: {
  roles: AdminRole[];
  excludeEmails?: string[];
  severity: AlertSeverityTag;
  subject: string;
  heading: string;
  summary: string;
  details: EmailAlertDetail[];
  ctaLabel?: string;
  ctaPath?: string;
  cooldownKey?: string;
  cooldownMs?: number;
}): Promise<{ sentCount: number; skippedReason?: string }> {
  if (!isEmailOtpConfigured()) {
    return { sentCount: 0, skippedReason: "email_unconfigured" };
  }

  if (params.cooldownKey && !shouldSendWithCooldown(params.cooldownKey, params.cooldownMs ?? 15 * 60_000)) {
    return { sentCount: 0, skippedReason: "cooldown_active" };
  }

  try {
    const exclude = new Set((params.excludeEmails || []).map((e) => e.trim().toLowerCase()));
    const auditors = await getActiveAuditors();
    const targets = Array.from(
      new Set(
        auditors
          .filter((a) => params.roles.includes(a.role) && !exclude.has(a.email))
          .map((a) => a.email)
      )
    );

    if (targets.length === 0) {
      return { sentCount: 0, skippedReason: "no_recipients" };
    }

    const { html, text } = buildCreditbuddyEmail({
      severity: params.severity,
      heading: params.heading,
      summary: params.summary,
      details: params.details,
      ctaLabel: params.ctaLabel,
      ctaPath: params.ctaPath,
    });

    const results = await Promise.all(
      targets.slice(0, 10).map((to) =>
        sendEmailViaResend({ to, subject: params.subject, html, text }).catch(() => ({
          sent: false,
          message: "send_failed",
        }))
      )
    );

    return { sentCount: results.filter((r) => r.sent).length };
  } catch (err) {
    console.warn("Automated role email failed:", err instanceof Error ? err.message : "unknown");
    return { sentCount: 0, skippedReason: "error" };
  }
}

export async function sendDirectEmail(params: {
  to: string;
  severity: AlertSeverityTag;
  subject: string;
  heading: string;
  summary: string;
  details: EmailAlertDetail[];
  ctaLabel?: string;
  ctaPath?: string;
}): Promise<boolean> {
  if (!isEmailOtpConfigured() || !params.to.includes("@")) return false;
  try {
    const { html, text } = buildCreditbuddyEmail({
      severity: params.severity,
      heading: params.heading,
      summary: params.summary,
      details: params.details,
      ctaLabel: params.ctaLabel,
      ctaPath: params.ctaPath,
    });
    const res = await sendEmailViaResend({
      to: params.to.trim().toLowerCase(),
      subject: params.subject,
      html,
      text,
    });
    return res.sent;
  } catch {
    return false;
  }
}
