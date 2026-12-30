"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  QrCode,
  Mail,
  Smartphone,
  KeyRound,
  Copy,
  Check,
  ArrowRight,
  AlertCircle,
  LogOut,
} from "lucide-react";
import { toast } from "sonner";

type MethodTab = "totp" | "email" | "mobile" | "backup";

interface MfaStatus {
  uid: string;
  displayName: string;
  role: string;
  maskedEmail: string;
  maskedPhone: string;
  hasPhone: boolean;
  totpEnabled: boolean;
  emailOtpEnabled: boolean;
  mobileOtpEnabled: boolean;
  backupCodesRemaining: number;
  emailDeliveryAvailable: boolean;
  mobileDeliveryAvailable: boolean;
  mfaEnrolled: boolean;
}

function Verify2FaInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get("redirect") || "/";
  const safeRedirect =
    rawRedirect.startsWith("/") && !rawRedirect.startsWith("//") ? rawRedirect : "/";

  const [status, setStatus] = useState<MfaStatus | null>(null);
  const [tab, setTab] = useState<MethodTab>("totp");
  const [errorMsg, setErrorMsg] = useState("");
  const [loading, setLoading] = useState(false);

  // TOTP enrollment state
  const [qrUrl, setQrUrl] = useState("");
  const [manualKey, setManualKey] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [copiedKey, setCopiedKey] = useState(false);

  // Email OTP state
  const [emailSent, setEmailSent] = useState(false);
  const [emailCode, setEmailCode] = useState("");

  // Mobile OTP state
  const [phoneInput, setPhoneInput] = useState("");
  const [mobileSent, setMobileSent] = useState(false);
  const [mobileCode, setMobileCode] = useState("");

  // Backup recovery code state
  const [backupCode, setBackupCode] = useState("");

  // One-time recovery codes shown after fresh enrollment
  const [newBackupCodes, setNewBackupCodes] = useState<string[] | null>(null);
  const [copiedCodes, setCopiedCodes] = useState(false);

  const loadStatus = async () => {
    try {
      const res = await fetch("/api/auth/2fa/status", { credentials: "same-origin" });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = await res.json();
      const loaded: MfaStatus | null = data.data || null;
      setStatus(loaded);
      if (loaded && !loaded.totpEnabled && loaded.mobileDeliveryAvailable && loaded.hasPhone) {
        setTab("mobile");
      }
    } catch {
      setErrorMsg("Unable to check 2-step verification status.");
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const startTotpSetup = async () => {
    setErrorMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa/setup-totp", {
        method: "POST",
        credentials: "same-origin",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to start authenticator setup");
      setQrUrl(data.qrCodeDataUrl);
      setManualKey(data.manualEntryKey);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not generate QR code");
    } finally {
      setLoading(false);
    }
  };

  const finishLogin = () => {
    toast.success("2-step verification complete");
    router.push(safeRedirect);
    router.refresh();
  };

  const verifyTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa/verify-totp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          token: totpCode.trim(),
          mode: qrUrl ? "enroll" : "verify",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid authenticator code");
      if (Array.isArray(data.backupCodes) && data.backupCodes.length > 0) {
        setNewBackupCodes(data.backupCodes);
        return;
      }
      finishLogin();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  };

  const sendEmailCode = async () => {
    setErrorMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa/send-email-otp", {
        method: "POST",
        credentials: "same-origin",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send email code");
      setEmailSent(true);
      toast.success(data.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to send email code");
    } finally {
      setLoading(false);
    }
  };

  const verifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa/verify-email-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ code: emailCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid code");
      finishLogin();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  };

  const sendMobileCode = async () => {
    setErrorMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa/send-mobile-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ phone: phoneInput || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send mobile code");
      setMobileSent(true);
      toast.success(data.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to send mobile OTP");
    } finally {
      setLoading(false);
    }
  };

  const verifyMobile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa/verify-mobile-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ otp: mobileCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid code");
      if (Array.isArray(data.backupCodes) && data.backupCodes.length > 0) {
        setNewBackupCodes(data.backupCodes);
        return;
      }
      finishLogin();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  };

  const verifyBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa/verify-backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ code: backupCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid recovery code");
      toast.success(`Verified. ${data.backupCodesRemaining} recovery codes left.`);
      router.push(safeRedirect);
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/session", { method: "DELETE", credentials: "same-origin" });
    router.push("/login");
  };

  if (newBackupCodes) {
    return (
      <div className="min-h-screen w-full bg-background text-text-primary flex items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-xl border border-border bg-surface p-8 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-lime text-brand-carbon">
              <KeyRound className="h-5 w-5" />
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight">
              Save your recovery backup codes
            </h1>
            <p className="text-xs text-text-muted leading-relaxed">
              Each code works once if you lose access to your authenticator app. Store them safely
              outside this browser — they will not be shown again.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 p-4 rounded-xl bg-surface-elevated border border-border font-mono text-sm">
            {newBackupCodes.map((code) => (
              <div key={code} className="px-3 py-2 rounded-lg bg-surface border border-border text-center font-semibold">
                {code}
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(newBackupCodes.join("\n"));
                setCopiedCodes(true);
                toast.success("Backup codes copied");
                setTimeout(() => setCopiedCodes(false), 2000);
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-surface-elevated py-2.5 text-xs font-semibold"
            >
              {copiedCodes ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
              {copiedCodes ? "Copied" : "Copy codes"}
            </button>
            <button
              type="button"
              onClick={finishLogin}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground py-2.5 text-xs font-semibold"
            >
              Enter dashboard <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-background text-text-primary flex items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-xl border border-border bg-surface p-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-brand-lime text-brand-carbon text-[11px] font-mono font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Step 2 of 2
            </span>
            <h1 className="font-display text-2xl font-bold tracking-tight">
              Verify your identity
            </h1>
            <p className="text-xs text-text-muted">
              Signed in as{" "}
              <span className="font-mono text-text-primary">
                {status?.maskedEmail || "verified member"}
              </span>{" "}
              ({status?.role || "Auditor"}). Use any enrolled method below to continue.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            title="Sign out"
            className="p-2 rounded-lg border border-border text-text-muted hover:text-danger"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        {/* Method Tabs */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl border border-border bg-surface-elevated text-[11px]">
          {(
            [
              ["totp", "Authenticator", QrCode],
              ["email", "Email", Mail],
              ["mobile", "WhatsApp", Smartphone],
              ["backup", "Backup", KeyRound],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setErrorMsg("");
              }}
              className={`flex flex-col items-center gap-1 py-2 rounded-lg font-semibold transition-colors ${
                tab === id
                  ? "bg-primary text-primary-foreground"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-danger/40 bg-danger/10 text-danger text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <p>{errorMsg}</p>
          </div>
        )}

        {/* TAB 1: Authenticator App (TOTP) */}
        {tab === "totp" && (
          <form onSubmit={verifyTotp} className="space-y-4">
            {!status?.totpEnabled && !qrUrl && (
              <div className="rounded-xl bg-surface-elevated border border-border p-4 space-y-3">
                <p className="text-xs text-text-muted leading-relaxed">
                  Pair Google Authenticator, Microsoft Authenticator, Authy, 1Password, or Duo.
                  Your secret is encrypted with AES-256-GCM on the server.
                </p>
                <button
                  type="button"
                  disabled={loading}
                  onClick={startTotpSetup}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-lavender text-brand-carbon text-xs font-semibold"
                >
                  <QrCode className="w-4 h-4" />
                  {loading ? "Generating..." : "Set up Authenticator App"}
                </button>
              </div>
            )}

            {qrUrl && (
              <div className="space-y-3">
                <div className="flex justify-center p-4 rounded-xl bg-white border border-border">
                  <img src={qrUrl} alt="Authenticator QR code" className="w-44 h-44 object-contain" />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={manualKey}
                    className="flex-1 font-mono text-[11px] px-3 py-2 rounded-lg border border-border bg-surface-elevated"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(manualKey);
                      setCopiedKey(true);
                      setTimeout(() => setCopiedKey(false), 2000);
                    }}
                    className="p-2 rounded-lg border border-border bg-surface-elevated"
                  >
                    {copiedKey ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="totp-code" className="text-xs font-medium">
                6-digit authenticator code
              </label>
              <input
                id="totp-code"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                className="w-full text-center font-mono text-xl tracking-[0.35em] rounded-xl border border-border bg-surface-elevated px-3 py-3 focus:border-primary focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading || totpCode.length !== 6 || (!status?.totpEnabled && !qrUrl)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground py-3 text-sm font-semibold disabled:opacity-50"
            >
              {loading ? "Verifying..." : "Verify & enter dashboard"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* TAB 2: Email OTP */}
        {tab === "email" && (
          <form onSubmit={verifyEmail} className="space-y-4">
            <div className="rounded-xl bg-surface-elevated border border-border p-4 space-y-2 text-xs">
              <p className="text-text-muted">
                Send a 6-digit single-use code to{" "}
                <span className="font-mono text-text-primary">{status?.maskedEmail}</span>.
              </p>
              {!status?.emailDeliveryAvailable && (
                <p className="text-warning">
                  Email provider not configured on server (set RESEND_API_KEY and RESEND_FROM_EMAIL).
                </p>
              )}
              <button
                type="button"
                disabled={loading || !status?.emailDeliveryAvailable}
                onClick={sendEmailCode}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-surface text-xs font-semibold disabled:opacity-50"
              >
                <Mail className="w-3.5 h-3.5" />
                {emailSent ? "Resend code" : "Send email code"}
              </button>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="email-otp" className="text-xs font-medium">
                6-digit email code
              </label>
              <input
                id="email-otp"
                inputMode="numeric"
                maxLength={6}
                required
                value={emailCode}
                onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                className="w-full text-center font-mono text-xl tracking-[0.35em] rounded-xl border border-border bg-surface-elevated px-3 py-3 focus:border-primary focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !emailSent || emailCode.length !== 6}
              className="w-full rounded-xl bg-primary text-primary-foreground py-3 text-sm font-semibold disabled:opacity-50"
            >
              {loading ? "Verifying..." : "Verify email code"}
            </button>
          </form>
        )}

        {/* TAB 3: WhatsApp / SMS OTP */}
        {tab === "mobile" && (
          <form onSubmit={verifyMobile} className="space-y-4">
            <div className="rounded-xl bg-surface-elevated border border-border p-4 space-y-3 text-xs">
              {status?.hasPhone ? (
                <p className="text-text-muted">
                  Send a 6-digit code via WhatsApp/SMS to{" "}
                  <span className="font-mono text-text-primary">{status.maskedPhone}</span>.
                </p>
              ) : (
                <div className="space-y-1.5">
                  <label htmlFor="mobile-phone" className="block font-medium">
                    Bind Indian mobile number (+91)
                  </label>
                  <input
                    id="mobile-phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, ""))}
                    placeholder="10-digit mobile number"
                    className="w-full font-mono rounded-lg border border-border bg-surface px-3 py-2 text-xs"
                  />
                </div>
              )}
              {status && !status.mobileDeliveryAvailable && (
                <p className="text-warning">
                  WhatsApp/SMS gateway is not configured on the server (set RENFLAIR_API_KEY).
                </p>
              )}
              <button
                type="button"
                disabled={loading || !status?.mobileDeliveryAvailable || (!status?.hasPhone && phoneInput.length !== 10)}
                onClick={sendMobileCode}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-surface text-xs font-semibold disabled:opacity-50"
              >
                <Smartphone className="w-3.5 h-3.5" />
                {mobileSent ? "Resend WhatsApp code" : "Send WhatsApp code"}
              </button>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="mobile-otp" className="text-xs font-medium">
                6-digit mobile code
              </label>
              <input
                id="mobile-otp"
                inputMode="numeric"
                maxLength={6}
                required
                value={mobileCode}
                onChange={(e) => setMobileCode(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                className="w-full text-center font-mono text-xl tracking-[0.35em] rounded-xl border border-border bg-surface-elevated px-3 py-3 focus:border-primary focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !mobileSent || mobileCode.length !== 6}
              className="w-full rounded-xl bg-primary text-primary-foreground py-3 text-sm font-semibold disabled:opacity-50"
            >
              {loading ? "Verifying..." : "Verify WhatsApp code"}
            </button>
          </form>
        )}

        {/* TAB 4: Recovery Backup Code */}
        {tab === "backup" && (
          <form onSubmit={verifyBackup} className="space-y-4">
            <p className="text-xs text-text-muted leading-relaxed">
              Use one of your single-use recovery codes ({status?.backupCodesRemaining ?? 0} remaining)
              if your authenticator app is unavailable.
            </p>
            <div className="space-y-1.5">
              <label htmlFor="backup-code" className="text-xs font-medium">
                Recovery code (XXXX-XXXX)
              </label>
              <input
                id="backup-code"
                required
                value={backupCode}
                onChange={(e) => setBackupCode(e.target.value.toUpperCase())}
                placeholder="ABCD-1234"
                className="w-full text-center font-mono text-lg tracking-widest rounded-xl border border-border bg-surface-elevated px-3 py-3 focus:border-primary focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading || backupCode.trim().length < 8}
              className="w-full rounded-xl bg-primary text-primary-foreground py-3 text-sm font-semibold disabled:opacity-50"
            >
              {loading ? "Checking..." : "Use recovery code"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function Verify2FaPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full bg-background flex items-center justify-center text-sm text-text-muted">
          Loading verification...
        </div>
      }
    >
      <Verify2FaInner />
    </Suspense>
  );
}
