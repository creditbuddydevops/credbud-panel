"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, KeyRound, Copy, Check, Trash2, AlertCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/apiFetch";
import { formatRelativeTime } from "@/lib/utils";

interface SecurityState {
  sessions: Array<{
    id: string;
    current: boolean;
    method: string;
    ip: string;
    userAgent: string;
    createdAt: string;
    expiresAt: string;
  }>;
  mfa: {
    totpEnabled: boolean;
    emailOtpEnabled: boolean;
    mobileOtpEnabled: boolean;
    backupCodesRemaining: number;
  };
  integrations: {
    resendEmail: boolean;
    renflairWhatsApp: boolean;
    ingestApiKey: boolean;
    mfaEncryptionSecret: boolean;
  };
}

export default function SettingsPage() {
  const [state, setState] = useState<SecurityState | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [showReauth, setShowReauth] = useState(false);
  const [reauthMethod, setReauthMethod] = useState<"totp" | "email" | "backup">("totp");
  const [reauthCode, setReauthCode] = useState("");
  const [reauthBusy, setReauthBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ data: SecurityState }>("/api/security/sessions");
      setState(res.data);
      if (res.data.mfa.totpEnabled) {
        setReauthMethod("totp");
      } else if (res.data.mfa.emailOtpEnabled) {
        setReauthMethod("email");
      } else {
        setReauthMethod("backup");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load security settings.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const sendReauthEmailCode = async () => {
    setReauthBusy(true);
    try {
      const res = await fetch("/api/auth/2fa/send-email-otp", {
        method: "POST",
        credentials: "same-origin",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send email code");
      toast.success(data.message || "Verification code sent to your email");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send email code");
    } finally {
      setReauthBusy(false);
    }
  };

  const regenerateCodes = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!reauthCode.trim()) {
      toast.error("Enter a verification code first");
      return;
    }
    setReauthBusy(true);
    try {
      const res = await apiFetch<{ backupCodes: string[] }>("/api/security/sessions", {
        method: "POST",
        body: JSON.stringify({ method: reauthMethod, code: reauthCode.trim() }),
      });
      setBackupCodes(res.backupCodes);
      setShowReauth(false);
      setReauthCode("");
      await load();
      toast.success("8 new recovery codes generated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not regenerate codes");
    } finally {
      setReauthBusy(false);
    }
  };

  const revokeSession = async (sessionId: string) => {
    try {
      await apiFetch(`/api/security/sessions?sessionId=${encodeURIComponent(sessionId)}`, {
        method: "DELETE",
      });
      toast.success("Session revoked");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not revoke session");
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-[-0.03em]">
            Security &amp;{" "}
            <span className="font-serif italic font-normal text-brand-lavender">
              settings
            </span>
          </h1>
          <p className="text-sm text-text-muted mt-1">
            Manage your 2-step verification methods, recovery codes, active sessions, and server readiness.
          </p>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-border bg-surface text-xs font-semibold"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl border border-danger/40 bg-danger/10 text-danger text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      {/* 2FA Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">2-step verification</h2>
            <ShieldCheck className="w-5 h-5 text-brand-lime" />
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between p-3 rounded-lg bg-surface-elevated border border-border">
              <span>Authenticator App (TOTP)</span>
              <span className={`font-mono font-semibold ${state?.mfa.totpEnabled ? "text-success" : "text-warning"}`}>
                {state?.mfa.totpEnabled ? "Enabled" : "Not enrolled"}
              </span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-surface-elevated border border-border">
              <span>Email 6-digit OTP</span>
              <span className={`font-mono font-semibold ${state?.mfa.emailOtpEnabled ? "text-success" : "text-text-muted"}`}>
                {state?.mfa.emailOtpEnabled ? "Ready" : "Needs RESEND_API_KEY"}
              </span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-surface-elevated border border-border">
              <span>WhatsApp / SMS OTP</span>
              <span className={`font-mono font-semibold ${state?.mfa.mobileOtpEnabled ? "text-success" : "text-text-muted"}`}>
                {state?.mfa.mobileOtpEnabled ? "Enabled" : "Optional"}
              </span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-surface-elevated border border-border">
              <span>Recovery backup codes</span>
              <span className="font-mono font-semibold">{state?.mfa.backupCodesRemaining ?? 0} remaining</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <Link
              href="/verify-2fa"
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
            >
              <KeyRound className="w-3.5 h-3.5" /> Manage / re-verify 2FA
            </Link>
            <button
              type="button"
              onClick={() => setShowReauth((prev) => !prev)}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-surface-elevated text-xs font-semibold"
            >
              Regenerate backup codes
            </button>
          </div>

          {showReauth && (
            <form
              onSubmit={regenerateCodes}
              className="rounded-xl border border-border bg-surface-elevated p-4 space-y-3 text-xs"
            >
              <p className="font-semibold text-text-primary">
                Confirm identity before rotating recovery codes
              </p>
              <div className="flex flex-wrap gap-2">
                {(["totp", "email", "backup"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setReauthMethod(m);
                      setReauthCode("");
                    }}
                    className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] ${
                      reauthMethod === m
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-surface border-border text-text-muted"
                    }`}
                  >
                    {m === "totp" ? "Authenticator" : m === "email" ? "Email OTP" : "Backup code"}
                  </button>
                ))}
                {reauthMethod === "email" && (
                  <button
                    type="button"
                    disabled={reauthBusy}
                    onClick={sendReauthEmailCode}
                    className="px-2.5 py-1 rounded-lg border border-border bg-surface text-[11px] font-semibold"
                  >
                    Send email code
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  value={reauthCode}
                  onChange={(e) => setReauthCode(e.target.value)}
                  placeholder={reauthMethod === "backup" ? "ABCD-1234" : "6-digit code"}
                  className="flex-1 rounded-lg border border-border bg-surface px-3 py-2 font-mono text-xs"
                />
                <button
                  type="submit"
                  disabled={reauthBusy || reauthCode.trim().length < 6}
                  className="px-3 py-2 rounded-lg bg-primary text-primary-foreground font-semibold disabled:opacity-50"
                >
                  {reauthBusy ? "Verifying..." : "Rotate codes"}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Server security readiness */}
        <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
          <h2 className="font-display text-lg font-bold">Server security status</h2>
          <p className="text-xs text-text-muted">
            Secrets live exclusively in server environment variables and are never exposed to the browser.
          </p>
          <div className="space-y-2.5 text-xs">
            {(
              [
                ["MFA AES-256-GCM & HMAC key", state?.integrations.mfaEncryptionSecret],
                ["Resend email OTP & invites", state?.integrations.resendEmail],
                ["Automated issue alert emails", state?.integrations.resendEmail],
                ["Renflair WhatsApp/SMS OTP", state?.integrations.renflairWhatsApp],
                ["Mobile telemetry ingest key", state?.integrations.ingestApiKey],
              ] as const
            ).map(([label, ok]) => (
              <div
                key={label}
                className="flex items-center justify-between p-3 rounded-lg bg-surface-elevated border border-border"
              >
                <span>{label}</span>
                <span className={`font-mono font-semibold ${ok ? "text-success" : "text-warning"}`}>
                  {ok ? "Configured" : "Missing env var"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {backupCodes && (
        <div className="rounded-xl border border-brand-lime bg-surface p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold">New recovery codes (save now)</h3>
            <button
              onClick={() => {
                navigator.clipboard.writeText(backupCodes.join("\n"));
                setCopied(true);
                toast.success("Copied");
                setTimeout(() => setCopied(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              Copy all
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-sm">
            {backupCodes.map((c) => (
              <div key={c} className="p-2.5 rounded-lg bg-surface-elevated border border-border text-center font-semibold">
                {c}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Sessions */}
      <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
        <h2 className="font-display text-lg font-bold">
          Your active verified sessions ({state?.sessions.length ?? 0})
        </h2>
        <div className="space-y-2.5">
          {!state?.sessions.length ? (
            <p className="text-xs text-text-muted">No active sessions found.</p>
          ) : (
            state.sessions.map((s) => (
              <div
                key={s.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-surface-elevated border border-border text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 font-mono">
                    <span className="font-semibold">{s.method}</span>
                    {s.current && (
                      <span className="px-2 py-0.5 rounded bg-brand-lime text-brand-carbon text-[10px] font-bold">
                        Current
                      </span>
                    )}
                    <span className="text-text-muted">{formatRelativeTime(s.createdAt)}</span>
                  </div>
                  <p className="font-mono text-[11px] text-text-muted">IP: {s.ip}</p>
                  <p className="text-[11px] text-text-muted truncate max-w-xl">{s.userAgent}</p>
                </div>
                {!s.current && (
                  <button
                    onClick={() => revokeSession(s.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-text-muted hover:text-danger shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Revoke
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
