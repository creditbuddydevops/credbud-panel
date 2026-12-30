"use client";

import React, { useEffect, useMemo, useState } from "react";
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
  Search,
  Clock,
  X,
  Mail,
  Loader2,
  Users,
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

type TeamTab = "directory" | "invites" | "roles";

const TEAM_PANEL_URL = (
  process.env.NEXT_PUBLIC_DASHBOARD_URL?.trim() || "https://panel.creditbuddy.org.in"
).replace(/\/+$/, "") + "/";

function initials(name: string, email: string): string {
  const src = (name || email || "A").trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

export default function AdminTeamPage() {
  const [tab, setTab] = useState<TeamTab>("directory");
  const [auditors, setAuditors] = useState<AuditorRow[]>([]);
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [emailAvailable, setEmailAvailable] = useState(false);
  const [selected, setSelected] = useState<AuditorDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [showInvite, setShowInvite] = useState(false);
  const [createdInvite, setCreatedInvite] = useState<{ url: string; emailSent: boolean; email: string } | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedPanelUrl, setCopiedPanelUrl] = useState(false);
  const [error, setError] = useState("");

  // Invite form
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRole, setInviteRole] = useState<AdminRole>("Developer");
  const [inviteDept, setInviteDept] = useState("");
  const [invitePhone, setInvitePhone] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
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
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filteredAuditors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditors.filter((m) => {
      const normalizedRole = m.role === "Owner" ? "Admin" : m.role;
      if (roleFilter !== "all" && normalizedRole !== roleFilter) return false;
      if (!q) return true;
      return (
        m.displayName?.toLowerCase().includes(q) ||
        m.email?.toLowerCase().includes(q) ||
        m.department?.toLowerCase().includes(q)
      );
    });
  }, [auditors, search, roleFilter]);

  const activeCount = auditors.filter((m) => m.status === "active").length;
  const mfaEnrolledCount = auditors.filter((m) => m.mfa?.enrolled || m.mfa?.totpEnabled).length;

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
      setCreatedInvite({
        url: res.data.inviteUrl,
        emailSent: res.data.emailSent,
        email: res.data.email,
      });
      toast.success(
        res.data.emailSent
          ? `Invite emailed to ${res.data.email}`
          : "Single-use invite link generated"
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

  const patchAuditor = async (
    uid: string,
    payload: Record<string, unknown>,
    successMsg: string,
    confirmMsg?: string
  ) => {
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    setBusyUid(uid);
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
    } finally {
      setBusyUid(null);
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
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-[-0.03em]">
            Team{" "}
            <span className="font-serif italic font-normal text-brand-lavender">
              &amp; access
            </span>
          </h1>
          <p className="text-sm text-text-muted mt-1">
            Manage roles, 2-step verification, and session access tracked in{" "}
            <code className="font-mono text-xs text-text-primary">auditor</code>.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-border bg-surface hover:bg-surface-elevated text-xs font-semibold transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setCreatedInvite(null);
              setShowInvite(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold transition-transform active:scale-[0.97]"
          >
            <Plus className="w-4 h-4" /> Invite member
          </button>
        </div>
      </div>

      {/* Compact Stats Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-border bg-surface p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted">Active members</p>
            <p className="font-display text-2xl font-bold mt-1">{activeCount}</p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-surface-elevated border border-border flex items-center justify-center text-text-muted">
            <Users className="w-4 h-4" />
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted">Pending invites</p>
            <p className="font-display text-2xl font-bold mt-1">{invites.length}</p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-surface-elevated border border-border flex items-center justify-center text-text-muted">
            <Mail className="w-4 h-4" />
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted">2FA enrolled</p>
            <p className="font-display text-2xl font-bold mt-1">
              {mfaEnrolledCount}
              <span className="text-sm font-mono font-normal text-text-muted">
                /{auditors.length}
              </span>
            </p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-brand-lime text-brand-carbon flex items-center justify-center">
            <ShieldCheck className="w-4 h-4" />
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl border border-danger/40 bg-danger/10 text-danger text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl border border-border bg-surface w-fit">
        {(
          [
            { id: "directory", label: `Directory (${auditors.length})` },
            { id: "invites", label: `Invites (${invites.length})` },
            { id: "roles", label: "Roles & sharing" },
          ] as Array<{ id: TeamTab; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === item.id
                ? "bg-primary text-primary-foreground"
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* DIRECTORY TAB */}
      {tab === "directory" && (
        <div className="rounded-xl border border-border bg-surface overflow-hidden">
          <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, email, or department"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-border bg-surface-elevated text-text-primary placeholder:text-text-muted focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="role-filter" className="text-xs text-text-muted">
                Role
              </label>
              <select
                id="role-filter"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-border bg-surface-elevated text-text-primary font-mono focus:outline-none"
              >
                <option value="all">All roles</option>
                <option value="Admin">Admin</option>
                <option value="Developer">Developer</option>
                <option value="Support">Support</option>
                <option value="Viewer">Viewer</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-text-muted bg-surface-elevated/40">
                  <th className="py-3 px-4 font-medium">Member</th>
                  <th className="py-3 px-4 font-medium">Role</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">2FA</th>
                  <th className="py-3 px-4 font-medium">Last active</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-text-muted">
                      <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                      Loading team directory...
                    </td>
                  </tr>
                ) : filteredAuditors.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-text-muted">
                      No team members match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredAuditors.map((m) => {
                    const isBusy = busyUid === m.uid;
                    return (
                      <tr key={m.uid} className="hover:bg-surface-elevated/50 transition-colors">
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => inspectMember(m.uid)}
                            className="flex items-center gap-3 text-left group"
                          >
                            <div className="h-9 w-9 rounded-lg bg-brand-lavender/90 text-brand-carbon font-bold text-xs flex items-center justify-center shrink-0">
                              {initials(m.displayName, m.email)}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-text-primary group-hover:underline truncate">
                                {m.displayName}
                              </p>
                              <p className="font-mono text-[11px] text-text-muted truncate">
                                {m.email}
                                {m.department ? ` · ${m.department}` : ""}
                              </p>
                            </div>
                          </button>
                        </td>
                        <td className="py-3.5 px-4">
                          <select
                            disabled={isBusy}
                            aria-label={`Role for ${m.email}`}
                            value={m.role === "Owner" ? "Admin" : m.role}
                            onChange={(e) =>
                              patchAuditor(
                                m.uid,
                                { role: e.target.value },
                                `Role updated to ${e.target.value}`
                              )
                            }
                            className="rounded-lg border border-border bg-surface-elevated px-2.5 py-1.5 text-xs font-mono disabled:opacity-50"
                          >
                            <option value="Admin">Admin</option>
                            <option value="Developer">Developer</option>
                            <option value="Support">Support</option>
                            <option value="Viewer">Viewer</option>
                          </select>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold border ${
                              m.status === "active"
                                ? "bg-success/10 text-success border-success/30"
                                : "bg-danger/10 text-danger border-danger/30"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                m.status === "active" ? "bg-success" : "bg-danger"
                              }`}
                            />
                            {m.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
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
                              <span className="px-1.5 py-0.5 rounded bg-surface-elevated border border-border text-text-primary">
                                Email
                              </span>
                            )}
                            {!m.mfa?.enrolled && !m.mfa?.totpEnabled && (
                              <span className="px-1.5 py-0.5 rounded bg-warning/15 text-warning border border-warning/30">
                                Pending
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[11px] text-text-muted">
                          <p className="text-text-primary">
                            {m.lastLoginAt ? formatRelativeTime(m.lastLoginAt) : "Never"}
                          </p>
                          <p>
                            {m.activeSessions || 0} session(s) &middot; {m.lastIp || "—"}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => inspectMember(m.uid)}
                              className="px-2.5 py-1.5 rounded-lg border border-border bg-surface hover:bg-surface-elevated font-medium transition-colors"
                            >
                              Inspect
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                patchAuditor(
                                  m.uid,
                                  { revokeSessions: true },
                                  "Active sessions revoked",
                                  `Sign out ${m.email} from all active sessions?`
                                )
                              }
                              title="Revoke active sessions"
                              className="p-1.5 rounded-lg border border-border text-text-muted hover:text-warning transition-colors disabled:opacity-50"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                patchAuditor(
                                  m.uid,
                                  { reset2fa: true },
                                  "2FA reset — member must re-enroll",
                                  `Reset 2-step verification for ${m.email}? They will have to re-enroll on next login.`
                                )
                              }
                              title="Reset 2-step verification"
                              className="p-1.5 rounded-lg border border-border text-text-muted hover:text-accent transition-colors disabled:opacity-50"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                patchAuditor(
                                  m.uid,
                                  { status: m.status === "active" ? "suspended" : "active" },
                                  m.status === "active" ? "Member suspended" : "Member restored",
                                  m.status === "active"
                                    ? `Suspend ${m.email} and revoke their access immediately?`
                                    : undefined
                                )
                              }
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors disabled:opacity-50 ${
                                m.status === "active"
                                  ? "border-border text-text-muted hover:text-danger hover:border-danger/40"
                                  : "border-success/40 text-success hover:bg-success/10"
                              }`}
                            >
                              {m.status === "active" ? "Suspend" : "Restore"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* INVITES TAB */}
      {tab === "invites" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-surface p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <h2 className="font-display text-sm font-bold">Panel sign-in link</h2>
              <p className="text-xs text-text-muted">
                Share this URL with already-invited members. New members must join via a single-use invite link.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
              <input
                readOnly
                aria-label="Panel sign-in URL"
                value={TEAM_PANEL_URL}
                className="flex-1 sm:w-72 font-mono text-xs px-3 py-2 rounded-lg border border-border bg-surface-elevated text-text-primary"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(TEAM_PANEL_URL);
                  setCopiedPanelUrl(true);
                  toast.success("Panel link copied");
                  setTimeout(() => setCopiedPanelUrl(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold shrink-0"
              >
                {copiedPanelUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedPanelUrl ? "Copied" : "Copy link"}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold">Pending invitations</h2>
              <p className="text-xs text-text-muted mt-0.5">
                Single-use 48-hour links locked to the exact invited email address.
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-md text-[11px] font-mono border ${
                emailAvailable
                  ? "bg-success/10 text-success border-success/30"
                  : "bg-warning/10 text-warning border-warning/30"
              }`}
            >
              {emailAvailable ? "Resend email active" : "Manual link copy"}
            </span>
          </div>

          {!invites.length ? (
            <div className="p-8 rounded-xl border border-border bg-surface-elevated/40 text-center space-y-2">
              <p className="text-sm font-semibold">No pending invitations</p>
              <p className="text-xs text-text-muted">
                Click &quot;Invite member&quot; to send a role-scoped onboarding link.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {invites.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-surface-elevated border border-border text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold text-text-primary">
                      {inv.displayName}{" "}
                      <span className="font-mono font-normal text-text-muted">({inv.email})</span>
                    </p>
                    <p className="font-mono text-[11px] text-text-muted inline-flex items-center gap-1.5">
                      <Clock className="w-3 h-3" /> {inv.role}
                      {inv.department ? ` · ${inv.department}` : ""} &middot; expires{" "}
                      {formatRelativeTime(inv.expiresAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => revokeInvite(inv.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-text-muted hover:text-danger hover:border-danger/40 transition-colors self-start"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Revoke
                  </button>
                </div>
              ))}
            </div>
          )}
          </div>
        </div>
      )}

      {/* ROLES & SHARING TAB */}
      {tab === "roles" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
            <h2 className="font-display text-base font-bold">Role permission matrix</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-border text-text-muted">
                    <th className="py-2.5 px-3">Permission</th>
                    <th className="py-2.5 px-3 text-center">Admin</th>
                    <th className="py-2.5 px-3 text-center">Developer</th>
                    <th className="py-2.5 px-3 text-center">Support</th>
                    <th className="py-2.5 px-3 text-center">Viewer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {[
                    "control:write",
                    "complaints:write",
                    "users:write",
                    "flags:write",
                    "errors:write",
                    "notifications:send",
                    "team:manage",
                    "settings:manage",
                    "pii:read",
                  ].map((perm) => (
                    <tr key={perm}>
                      <td className="py-2.5 px-3">{perm}</td>
                      {(["Admin", "Developer", "Support", "Viewer"] as const).map((role) => (
                        <td key={role} className="py-2.5 px-3 text-center">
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

          <div className="rounded-xl border border-border bg-surface p-6 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-brand-lime" />
              <h2 className="font-display text-base font-bold">Sharing checklist</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {[
                ["01", "Deploy on HTTPS", "Set all server env vars and NEXT_PUBLIC_DASHBOARD_URL to your HTTPS domain."],
                ["02", "Allow your domain", "Add the domain under Firebase Auth Authorized domains in creditbuddy-main."],
                ["03", "Invite with least privilege", "Assign Developer, Support, or Viewer unless Admin access is required."],
                ["04", "Enforce 2FA & review", "Every login, IP, and role change is written to the server-only auditor collection."],
              ].map(([num, title, desc]) => (
                <div key={num} className="p-4 rounded-xl bg-surface-elevated border border-border space-y-1">
                  <p className="font-mono text-brand-lime font-bold">{num}</p>
                  <p className="font-semibold text-text-primary">{title}</p>
                  <p className="text-text-muted leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Audit Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60">
          <div className="w-full max-w-md h-full bg-surface border-l border-border p-6 flex flex-col gap-5 overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-lg bg-brand-lavender text-brand-carbon font-bold text-sm flex items-center justify-center shrink-0">
                  {initials(selected.profile.displayName, selected.profile.email)}
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-bold truncate">
                    {selected.profile.displayName}
                  </h3>
                  <p className="font-mono text-[11px] text-text-muted truncate">
                    {selected.profile.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close drawer"
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-lg border border-border text-text-muted hover:text-text-primary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-surface-elevated border border-border">
                <p className="text-text-muted">Role</p>
                <p className="font-mono font-semibold mt-0.5">{selected.profile.role}</p>
              </div>
              <div className="p-3 rounded-lg bg-surface-elevated border border-border">
                <p className="text-text-muted">Logins</p>
                <p className="font-mono font-semibold mt-0.5">{selected.profile.loginCount || 0}</p>
              </div>
              <div className="p-3 rounded-lg bg-surface-elevated border border-border col-span-2">
                <p className="text-text-muted">UID &amp; invited by</p>
                <p className="font-mono text-[11px] mt-0.5 break-all">{selected.profile.uid}</p>
                <p className="text-[11px] text-text-muted mt-1">
                  Invited by {selected.profile.invitedByEmail || "system"}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold">
                Active MFA sessions ({selected.sessions.length})
              </p>
              {!selected.sessions.length ? (
                <p className="text-xs text-text-muted">No active sessions.</p>
              ) : (
                selected.sessions.map((s) => (
                  <div
                    key={s.id}
                    className="p-3 rounded-lg bg-surface-elevated border border-border text-xs space-y-0.5"
                  >
                    <div className="flex items-center justify-between font-mono">
                      <span className="font-semibold">{s.method}</span>
                      <span className="text-[10px] text-text-muted">
                        {formatRelativeTime(s.createdAt)}
                      </span>
                    </div>
                    <p className="font-mono text-[10px] text-text-muted">IP: {s.ip}</p>
                    <p className="text-[10px] text-text-muted truncate">{s.userAgent}</p>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold">Recent activity</p>
              {!selected.events.length ? (
                <p className="text-xs text-text-muted">No events recorded.</p>
              ) : (
                selected.events.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3 rounded-lg bg-surface-elevated border border-border text-xs"
                  >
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
        </div>
      )}

      {/* Invite Modal */}
      {showInvite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-surface p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">Invite team member</h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowInvite(false)}
                className="p-1 rounded-lg text-text-muted hover:text-text-primary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createdInvite ? (
              <div className="space-y-4">
                <p className="text-xs text-text-muted leading-relaxed">
                  {createdInvite.emailSent
                    ? `Invitation emailed to ${createdInvite.email}. You can also copy the single-use backup link below (expires in 48 hours).`
                    : `Share this single-use link directly with ${createdInvite.email}. It expires in 48 hours and only accepts that exact email address.`}
                </p>
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={createdInvite.url}
                    className="flex-1 font-mono text-[11px] px-3 py-2 rounded-lg border border-border bg-surface-elevated"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(createdInvite.url);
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
                    type="button"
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
                  <label htmlFor="inv-name" className="block text-xs font-medium">
                    Full name
                  </label>
                  <input
                    id="inv-name"
                    required
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="Teammate name"
                    className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="inv-email" className="block text-xs font-medium">
                    Work email
                  </label>
                  <input
                    id="inv-email"
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="teammate@domain.com"
                    className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="inv-role" className="block text-xs font-medium">
                      Role
                    </label>
                    <select
                      id="inv-role"
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as AdminRole)}
                      className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs focus:outline-none"
                    >
                      <option value="Admin">Admin</option>
                      <option value="Developer">Developer</option>
                      <option value="Support">Support</option>
                      <option value="Viewer">Viewer</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="inv-dept" className="block text-xs font-medium">
                      Department
                    </label>
                    <input
                      id="inv-dept"
                      value={inviteDept}
                      onChange={(e) => setInviteDept(e.target.value)}
                      placeholder="Engineering"
                      className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs focus:outline-none"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label htmlFor="inv-phone" className="block text-xs font-medium">
                    WhatsApp number (optional, for SMS 2FA)
                  </label>
                  <input
                    id="inv-phone"
                    type="tel"
                    maxLength={10}
                    value={invitePhone}
                    onChange={(e) => setInvitePhone(e.target.value.replace(/\D/g, ""))}
                    placeholder="10-digit Indian mobile"
                    className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs focus:outline-none"
                  />
                </div>
                <p
                  className={`text-[11px] ${
                    emailAvailable ? "text-success" : "text-warning"
                  }`}
                >
                  {emailAvailable
                    ? "Auto-email enabled via Resend (verified domain)."
                    : "Auto-email off; a copyable invite link will be generated."}
                </p>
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
                    {submitting ? "Creating..." : emailAvailable ? "Send invite" : "Create invite"}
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
