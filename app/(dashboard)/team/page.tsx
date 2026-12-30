"use client";

import React, { useEffect, useState } from "react";
import {
  Plus,
  Copy,
  Check,
  ShieldCheck,
  Trash2,
  RefreshCw,
  LogOut,
  KeyRound,
  AlertCircle,
  Users,
  Clock,
} from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/apiFetch";
import { ROLE_PERMISSIONS } from "@/lib/rbac";
import { formatRelativeTime } from "@/lib/utils";
import type { AdminRole } from "@/types";

interface AuditorRow {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  status: "active" | "invited" | "suspended" | "revoked";
  department?: string;
  phone?: string;
  invitedByEmail?: string;
  joinedAt?: string;
  lastLoginAt?: string;
  lastIp?: string;
  lastUserAgent?: string;
  loginCount?: number;
  activeSessions?: number;
  mfa?: {
    enrolled?: boolean;
    totpEnabled?: boolean;
    emailOtpEnabled?: boolean;
    mobileOtpEnabled?: boolean;
    backupCodesRemaining?: number;
    lastMethod?: string;
  };
}

interface InviteRow {
  id: string;
  email: string;
  displayName: string;
  role: string;
  department: string;
  invitedByEmail: string;
  createdAt: string;
  expiresAt: string;
}

interface AuditorDetail {
  profile: AuditorRow;
  events: Array<{ id: string; type: string; summary: string; ip: string; timestamp: string }>;
  sessions: Array<{ id: string; method: string; ip: string; userAgent: string; createdAt: string }>;
}

export default function AdminTeamPage() {
  const [auditors, setAuditors] = useState<AuditorRow[]>([]);
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [emailAvailable, setEmailAvailable] = useState(false);
  const [selected, setSelected] = useState<AuditorDetail | null>(null);
  const [showInvite, setShowInvite] = useState(false);
  const [createdInviteUrl, setCreatedInviteUrl] = useState("");
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [error, setError] = useState("");

  // Invite form
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRole, setInviteRole] = useState<AdminRole>("Developer");
  const [inviteDept, setInviteDept] = useState("");
  const [invitePhone, setInvitePhone] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setError("");
    try {
      const res = await apiFetch<{
        data: { auditors: AuditorRow[]; invites: InviteRow[]; emailDeliveryAvailable: boolean };
      }>("/api/team");
      setAuditors(res.data.auditors || []);
      setInvites(res.data.invites || []);
      setEmailAvailable(Boolean(res.data.emailDeliveryAvailable));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Admin access required to manage auditors.");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const inspectMember = async (uid: string) => {
    try {
      const res = await apiFetch<{ data: AuditorDetail }>(`/api/team/${uid}`);
      setSelected(res.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load member audit trail");
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        data: { inviteUrl: string; emailSent: boolean; email: string };
      }>("/api/team", {
        method: "POST",
        body: JSON.stringify({
          email: inviteEmail.trim(),
          displayName: inviteName.trim(),
          role: inviteRole,
          department: inviteDept.trim(),
          phone: invitePhone.trim(),
          mfaRequired: true,
        }),
      });
      setCreatedInviteUrl(res.data.inviteUrl);
      toast.success(
        res.data.emailSent
          ? `Invite emailed to ${res.data.email}`
          : "Single-use invite link generated — copy and share securely"
      );
      setInviteEmail("");
      setInviteName("");
      setInviteDept("");
      setInvitePhone("");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invite failed");
    } finally {
      setSubmitting(false);
    }
  };

  const patchAuditor = async (uid: string, payload: Record<string, unknown>, successMsg: string) => {
    try {
      await apiFetch(`/api/team/${uid}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      toast.success(successMsg);
      await load();
      if (selected?.profile.uid === uid) {
        await inspectMember(uid);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    }
  };

  const revokeInvite = async (id: string) => {
    try {
      await apiFetch(`/api/team/invite?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      setInvites((prev) => prev.filter((i) => i.id !== id));
      toast.success("Pending invitation revoked");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to revoke invite");
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-[-0.03em]">
            Team &amp;{" "}
            <span className="font-serif italic font-normal text-brand-lavender">
              auditor registry
            </span>
          </h1>
          <p className="text-sm text-text-muted mt-1">
            Every dashboard user is tracked in the server-only <code className="font-mono text-xs">auditor</code> Firestore collection.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={load}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-border bg-surface text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button
            onClick={() => {
              setCreatedInviteUrl("");
              setShowInvite(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold"
          >
            <Plus className="w-4 h-4" /> Invite member
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl border border-danger/40 bg-danger/10 text-danger text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      {/* Auditor directory */}
      <div className="rounded-xl border border-border bg-surface overflow-hidden">
        <div className="p-5 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-text-muted" />
            <h2 className="font-display text-base font-bold">
              Auditor collection ({auditors.length})
            </h2>
          </div>
          <span className="font-mono text-[11px] text-text-muted">Admin SDK write-only</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-text-muted">
                <th className="py-3 px-4">Member</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">2-Step Auth</th>
                <th className="py-3 px-4">Last access &amp; IP</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {!auditors.length ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-text-muted">
                    No auditor records loaded yet.
                  </td>
                </tr>
              ) : (
                auditors.map((m) => (
                  <tr key={m.uid} className="hover:bg-surface-elevated/60">
                    <td className="py-3 px-4">
                      <button
                        onClick={() => inspectMember(m.uid)}
                        className="text-left group"
                      >
                        <p className="font-semibold text-text-primary group-hover:underline">
                          {m.displayName}
                        </p>
                        <p className="font-mono text-[11px] text-text-muted">{m.email}</p>
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={m.role === "Owner" ? "Admin" : m.role}
                        onChange={(e) =>
                          patchAuditor(m.uid, { role: e.target.value }, `Role set to ${e.target.value}`)
                        }
                        className="rounded-lg border border-border bg-surface-elevated px-2.5 py-1 text-xs font-mono"
                      >
                        <option value="Admin">Admin</option>
                        <option value="Developer">Developer</option>
                        <option value="Support">Support</option>
                        <option value="Viewer">Viewer</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold border ${
                          m.status === "active"
                            ? "bg-success/15 text-success border-success/30"
                            : "bg-danger/15 text-danger border-danger/30"
                        }`}
                      >
                        {m.status}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1 font-mono text-[10px]">
                        {m.mfa?.totpEnabled && (
                          <span className="px-1.5 py-0.5 rounded bg-brand-lime text-brand-carbon font-bold">
                            TOTP
                          </span>
                        )}
                        {m.mfa?.mobileOtpEnabled && (
                          <span className="px-1.5 py-0.5 rounded bg-brand-lavender text-brand-carbon font-bold">
                            SMS
                          </span>
                        )}
                        {m.mfa?.emailOtpEnabled && (
                          <span className="px-1.5 py-0.5 rounded bg-surface-elevated border border-border">
                            Email
                          </span>
                        )}
                        {!m.mfa?.enrolled && (
                          <span className="px-1.5 py-0.5 rounded bg-warning/15 text-warning border border-warning/30">
                            Pending
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-text-muted">
                      <p>{m.lastLoginAt ? formatRelativeTime(m.lastLoginAt) : "Never"}</p>
                      <p>{m.lastIp || "—"} &bull; {m.loginCount || 0} logins</p>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => inspectMember(m.uid)}
                          className="px-2 py-1 rounded-lg border border-border hover:bg-surface"
                        >
                          Audit
                        </button>
                        <button
                          onClick={() =>
                            patchAuditor(m.uid, { revokeSessions: true }, "Active sessions revoked")
                          }
                          title="Force sign out everywhere"
                          className="p-1.5 rounded-lg border border-border text-text-muted hover:text-warning"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() =>
                            patchAuditor(m.uid, { reset2fa: true }, "2FA reset — member must re-enroll")
                          }
                          title="Reset 2-step verification"
                          className="p-1.5 rounded-lg border border-border text-text-muted hover:text-accent"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() =>
                            patchAuditor(
                              m.uid,
                              { status: m.status === "active" ? "suspended" : "active" },
                              m.status === "active" ? "Member suspended" : "Member restored"
                            )
                          }
                          className="px-2 py-1 rounded-lg border border-border text-[11px] hover:border-danger/40"
                        >
                          {m.status === "active" ? "Suspend" : "Restore"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Member Audit Drawer */}
      {selected && (
        <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-display text-lg font-bold">{selected.profile.displayName}</h3>
              <p className="font-mono text-xs text-text-muted">
                {selected.profile.email} &bull; UID {selected.profile.uid}
              </p>
              <p className="text-xs text-text-muted mt-1">
                Invited by {selected.profile.invitedByEmail || "system"} &bull;{" "}
                {selected.sessions.length} active session(s)
              </p>
            </div>
            <button
              onClick={() => setSelected(null)}
              className="px-3 py-1 rounded-lg border border-border text-xs"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold">Recent auditor activity</p>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {!selected.events.length ? (
                  <p className="text-xs text-text-muted">No events recorded.</p>
                ) : (
                  selected.events.map((ev) => (
                    <div key={ev.id} className="p-3 rounded-lg bg-surface-elevated border border-border text-xs">
                      <div className="flex items-center justify-between font-mono text-[10px] text-text-muted">
                        <span className="text-text-primary font-semibold">{ev.type}</span>
                        <span>{formatRelativeTime(ev.timestamp)}</span>
                      </div>
                      <p className="text-text-muted mt-0.5">{ev.summary}</p>
                      <p className="font-mono text-[10px] text-text-muted mt-0.5">IP: {ev.ip}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold">Active MFA sessions</p>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {!selected.sessions.length ? (
                  <p className="text-xs text-text-muted">No active sessions.</p>
                ) : (
                  selected.sessions.map((s) => (
                    <div key={s.id} className="p-3 rounded-lg bg-surface-elevated border border-border text-xs space-y-0.5">
                      <div className="flex items-center justify-between font-mono">
                        <span className="font-semibold">{s.method}</span>
                        <span className="text-[10px] text-text-muted">{formatRelativeTime(s.createdAt)}</span>
                      </div>
                      <p className="font-mono text-[10px] text-text-muted">IP: {s.ip}</p>
                      <p className="text-[10px] text-text-muted truncate">{s.userAgent}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pending invites */}
      <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
        <h2 className="font-display text-base font-bold">Pending single-use invites ({invites.length})</h2>
        {!invites.length ? (
          <p className="text-xs text-text-muted">No pending invitations.</p>
        ) : (
          <div className="space-y-2">
            {invites.map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between gap-4 p-3 rounded-xl bg-surface-elevated border border-border text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold">{inv.displayName} ({inv.email})</p>
                  <p className="font-mono text-[11px] text-text-muted inline-flex items-center gap-1.5">
                    <Clock className="w-3 h-3" /> {inv.role} &bull; expires {formatRelativeTime(inv.expiresAt)}
                  </p>
                </div>
                <button
                  onClick={() => revokeInvite(inv.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border text-text-muted hover:text-danger"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* How to share with your team */}
      <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-brand-lime" />
          <h2 className="font-display text-base font-bold">How to share this dashboard securely with your team</h2>
        </div>
        <ol className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <li className="p-4 rounded-xl bg-surface-elevated border border-border space-y-1">
            <p className="font-mono text-brand-lime font-bold">01</p>
            <p className="font-semibold">Deploy on HTTPS</p>
            <p className="text-text-muted leading-relaxed">
              Host <code className="font-mono">credbud_ecosystem</code> on Vercel or Cloud Run with all <code className="font-mono">.env.local</code> keys and <code className="font-mono">NEXT_PUBLIC_DASHBOARD_URL</code> set to your HTTPS domain.
            </p>
          </li>
          <li className="p-4 rounded-xl bg-surface-elevated border border-border space-y-1">
            <p className="font-mono text-brand-lime font-bold">02</p>
            <p className="font-semibold">Allow your domain</p>
            <p className="text-text-muted leading-relaxed">
              Add your deployed domain under Firebase Console &rarr; Authentication &rarr; Settings &rarr; Authorized domains in <code className="font-mono">creditbuddy-main</code>.
            </p>
          </li>
          <li className="p-4 rounded-xl bg-surface-elevated border border-border space-y-1">
            <p className="font-mono text-brand-lime font-bold">03</p>
            <p className="font-semibold">Send single-use invite</p>
            <p className="text-text-muted leading-relaxed">
              Click <strong>Invite member</strong> above with least-privilege role. Copy and share the 48-hour link (or configure Resend for auto-emailing).
            </p>
          </li>
          <li className="p-4 rounded-xl bg-surface-elevated border border-border space-y-1">
            <p className="font-mono text-brand-lime font-bold">04</p>
            <p className="font-semibold">Mandatory 2FA &amp; audit</p>
            <p className="text-text-muted leading-relaxed">
              Each teammate enrolls Authenticator App / backup codes on first login. Every sign-in, IP, role, and edit is tracked in <code className="font-mono">auditor</code>.
            </p>
          </li>
        </ol>
      </div>

      {/* Role permissions matrix */}
      <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
        <h2 className="font-display text-base font-bold">Role permission matrix</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead>
              <tr className="border-b border-border text-text-muted">
                <th className="py-2 px-3">Permission</th>
                <th className="py-2 px-3 text-center">Admin</th>
                <th className="py-2 px-3 text-center">Developer</th>
                <th className="py-2 px-3 text-center">Support</th>
                <th className="py-2 px-3 text-center">Viewer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {[
                "control:write",
                "complaints:write",
                "users:write",
                "flags:write",
                "errors:write",
                "team:manage",
                "settings:manage",
                "pii:read",
              ].map((perm) => (
                <tr key={perm}>
                  <td className="py-2 px-3">{perm}</td>
                  {(["Admin", "Developer", "Support", "Viewer"] as const).map((role) => (
                    <td key={role} className="py-2 px-3 text-center">
                      {ROLE_PERMISSIONS[role]?.includes(perm) ? (
                        <Check className="w-4 h-4 text-success mx-auto" />
                      ) : (
                        <span className="text-text-muted/40">—</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invite Modal */}
      {showInvite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-surface p-6 space-y-4">
            <h3 className="font-display text-lg font-bold">Invite team member</h3>

            {createdInviteUrl ? (
              <div className="space-y-4">
                <p className="text-xs text-text-muted leading-relaxed">
                  Share this single-use link directly with the invited teammate. It expires in 48 hours and only works for the exact invited email address.
                </p>
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={createdInviteUrl}
                    className="flex-1 font-mono text-[11px] px-3 py-2 rounded-lg border border-border bg-surface-elevated"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(createdInviteUrl);
                      setCopiedInvite(true);
                      toast.success("Invite link copied");
                      setTimeout(() => setCopiedInvite(false), 2000);
                    }}
                    className="p-2 rounded-lg bg-primary text-primary-foreground"
                  >
                    {copiedInvite ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <div className="flex justify-end">
                  <button
                    onClick={() => setShowInvite(false)}
                    className="px-4 py-2 rounded-lg border border-border text-xs font-semibold"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleInvite} className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Full name</label>
                  <input
                    required
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="Teammate name"
                    className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Work email</label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="teammate@domain.com"
                    className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Role</label>
                    <select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as AdminRole)}
                      className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs"
                    >
                      <option value="Admin">Admin (top role)</option>
                      <option value="Developer">Developer</option>
                      <option value="Support">Support</option>
                      <option value="Viewer">Viewer</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Department</label>
                    <input
                      value={inviteDept}
                      onChange={(e) => setInviteDept(e.target.value)}
                      placeholder="Ops / Eng"
                      className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">WhatsApp number (optional, for SMS 2FA)</label>
                  <input
                    type="tel"
                    maxLength={10}
                    value={invitePhone}
                    onChange={(e) => setInvitePhone(e.target.value.replace(/\D/g, ""))}
                    placeholder="10-digit Indian mobile"
                    className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs"
                  />
                </div>
                {!emailAvailable && (
                  <p className="text-[11px] text-warning">
                    Auto-email delivery is off (RESEND_API_KEY not set); you will get a copyable link instead.
                  </p>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowInvite(false)}
                    className="px-3 py-2 rounded-lg border border-border text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50"
                  >
                    {submitting ? "Creating..." : "Create invite"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
