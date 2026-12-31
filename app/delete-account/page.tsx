"use client";

import React, { useState } from "react";
import { CheckCircle2, Loader2, ShieldAlert, Trash2 } from "lucide-react";
import { signInWithCustomToken, signOut } from "firebase/auth";
import { auth } from "@/lib/firebaseClient";

interface AccountSummary {
  uidPreview: string;
  name: string;
  phone: string | null;
  email: string | null;
  createdAt: string | null;
  lastSignInAt: string | null;
  counts: {
    loans: number;
    transactions: number;
    complaints: number;
    waitlist: number;
  };
  canDelete: boolean;
  blockedReason: string | null;
}

export default function DeleteAccountPage() {
  const [phone, setPhone] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [idToken, setIdToken] = useState<string | null>(null);
  const [summary, setSummary] = useState<AccountSummary | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deleted, setDeleted] = useState(false);

  const sendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const digits = phone.replace(/\D/g, "").slice(-10);
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setError("Enter a valid 10-digit Indian mobile number.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/mobile/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: digits, countryCode: "91" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Unable to send verification code.");
      setOtpSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send verification code.");
    } finally {
      setBusy(false);
    }
  };

  const verifyOtpAndLoadAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const digits = phone.replace(/\D/g, "").slice(-10);
    if (!/^\d{6}$/.test(otp.trim())) {
      setError("Enter the 6-digit verification code.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/mobile/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: digits, otp: otp.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.customToken) {
        throw new Error(json.error || "Invalid or expired verification code.");
      }

      const cred = await signInWithCustomToken(auth, json.customToken);
      const token = await cred.user.getIdToken(true);

      const summaryRes = await fetch("/api/mobile/account/summary", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const summaryJson = await summaryRes.json().catch(() => ({}));
      if (!summaryRes.ok || !summaryJson.data) {
        throw new Error(summaryJson.error || "Could not load your account details.");
      }

      setIdToken(token);
      setSummary(summaryJson.data as AccountSummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!idToken || !summary?.canDelete) return;
    if (confirmText.trim() !== "DELETE") {
      setError("Type DELETE exactly to confirm.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/mobile/account/delete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ confirm: "DELETE" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not delete account.");
      await signOut(auth).catch(() => {});
      setIdToken(null);
      setSummary(null);
      setDeleted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Deletion failed.");
    } finally {
      setBusy(false);
    }
  };

  const resetAuth = async () => {
    setError("");
    setIdToken(null);
    setSummary(null);
    setConfirmText("");
    setOtp("");
    setOtpSent(false);
    try {
      await signOut(auth);
    } catch {
      // ignore sign-out cleanup error
    }
  };

  return (
    <div className="min-h-screen bg-background text-text-primary px-6 py-12">
      <div className="max-w-[680px] mx-auto space-y-8">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl border border-border bg-surface flex items-center justify-center shrink-0">
            <Trash2 className="h-5 w-5 text-danger" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-[-0.03em]">
              Delete your account
            </h1>
            <p className="text-xs text-text-muted">
              Verify your phone number with an OTP to review and delete your Creditbuddy account.
            </p>
          </div>
        </div>

        {deleted ? (
          <div className="p-6 rounded-xl border border-success/40 bg-surface space-y-3">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 text-success shrink-0" />
              <h2 className="font-display text-lg font-bold text-text-primary">
                Account deleted
              </h2>
            </div>
            <p className="text-sm text-text-muted leading-relaxed">
              Your Creditbuddy sign-in profile, personal details, support tickets, waitlist entries,
              active presence, and diagnostics logs have been permanently removed. Uninstall the app
              or clear app storage on any signed-in devices.
            </p>
          </div>
        ) : (
          <>
            <div className="p-6 rounded-xl border border-border bg-surface space-y-6">
              {!summary ? (
                !otpSent ? (
                  <form onSubmit={sendOtp} className="space-y-4">
                    <div className="space-y-2">
                      <label htmlFor="delete-phone" className="block text-xs font-medium text-text-primary">
                        Registered mobile number
                      </label>
                      <div className="flex items-center rounded-xl border border-border bg-surface-elevated overflow-hidden focus-within:border-primary">
                        <span className="px-3.5 text-sm font-mono text-text-muted border-r border-border">
                          +91
                        </span>
                        <input
                          id="delete-phone"
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          value={phone}
                          onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                          className="w-full px-4 py-3 text-sm bg-transparent text-text-primary focus:outline-none"
                          placeholder="10-digit mobile number"
                        />
                      </div>
                      <p className="text-xs text-text-muted leading-relaxed">
                        After verifying the 6-digit OTP sent to WhatsApp, we will show your account details before anything is deleted.
                      </p>
                    </div>
                    <button
                      type="submit"
                      disabled={busy || phone.length !== 10}
                      className="w-full py-3 rounded-xl bg-primary text-primary-foreground text-sm font-bold disabled:opacity-50 flex items-center justify-center gap-2 transition-opacity"
                    >
                      {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>Send verification OTP</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={verifyOtpAndLoadAccount} className="space-y-4">
                    <div className="space-y-2">
                      <label htmlFor="delete-otp" className="block text-xs font-medium text-text-primary">
                        6-digit OTP sent to +91 {phone}
                      </label>
                      <input
                        id="delete-otp"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        className="w-full px-4 py-3 text-sm font-mono tracking-[0.2em] rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none focus:border-primary"
                        placeholder="000000"
                      />
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setOtpSent(false);
                          setOtp("");
                          setError("");
                        }}
                        className="px-4 py-3 rounded-xl border border-border text-sm font-medium text-text-primary hover:bg-surface-elevated disabled:opacity-50"
                      >
                        Change number
                      </button>
                      <button
                        type="submit"
                        disabled={busy || otp.length !== 6}
                        className="flex-1 py-3 rounded-xl bg-primary text-primary-foreground text-sm font-bold disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>Verify and review account</span>
                      </button>
                    </div>
                  </form>
                )
              ) : (
                <form onSubmit={confirmDelete} className="space-y-6">
                  <div className="space-y-3">
                    <h2 className="font-display text-base font-bold text-text-primary">
                      Verified account details
                    </h2>
                    <div className="rounded-xl border border-border bg-surface-elevated divide-y divide-border text-sm">
                      <DetailRow label="Name" value={summary.name} />
                      <DetailRow label="Mobile number" value={summary.phone || "Not linked"} mono />
                      <DetailRow label="Email" value={summary.email || "Not linked"} />
                      <DetailRow label="Account ID" value={summary.uidPreview} mono />
                      <DetailRow
                        label="Created"
                        value={
                          summary.createdAt
                            ? new Date(summary.createdAt).toLocaleDateString("en-IN", {
                                year: "numeric",
                                month: "short",
                                day: "numeric",
                              })
                            : "Unknown"
                        }
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <CountCard label="Loans" value={summary.counts.loans} />
                      <CountCard label="Transactions" value={summary.counts.transactions} />
                      <CountCard label="Tickets" value={summary.counts.complaints} />
                      <CountCard label="Waitlist" value={summary.counts.waitlist} />
                    </div>
                  </div>

                  {summary.canDelete ? (
                    <>
                      <div className="p-4 rounded-xl border border-danger/40 bg-danger/10 flex items-start gap-3">
                        <ShieldAlert className="w-5 h-5 text-danger shrink-0 mt-0.5" />
                        <p className="text-xs text-text-muted leading-relaxed">
                          Confirming below permanently deletes the account and records shown above. This cannot be undone.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <label htmlFor="confirm-delete-input" className="block text-xs font-medium text-text-primary">
                          Type DELETE to confirm
                        </label>
                        <input
                          id="confirm-delete-input"
                          type="text"
                          value={confirmText}
                          onChange={(e) => setConfirmText(e.target.value)}
                          className="w-full px-4 py-3 text-sm font-mono rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none focus:border-danger"
                          placeholder="DELETE"
                        />
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={resetAuth}
                          className="px-4 py-3 rounded-xl border border-border text-sm font-medium text-text-primary hover:bg-surface-elevated disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={busy || confirmText.trim() !== "DELETE"}
                          className="flex-1 py-3 rounded-xl bg-danger text-white text-sm font-bold disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                          <span>Delete account permanently</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-4">
                      <div className="p-4 rounded-xl border border-warning/40 bg-warning/10 text-xs text-text-primary">
                        {summary.blockedReason}
                      </div>
                      <button
                        type="button"
                        onClick={resetAuth}
                        className="w-full py-3 rounded-xl border border-border text-sm font-medium text-text-primary hover:bg-surface-elevated"
                      >
                        Sign out
                      </button>
                    </div>
                  )}
                </form>
              )}

              {error && (
                <p className="text-xs text-danger" role="alert">
                  {error}
                </p>
              )}
            </div>

            <div className="p-6 rounded-xl border border-border bg-surface space-y-3 text-xs text-text-muted leading-relaxed">
              <p className="font-medium text-text-primary">What gets removed</p>
              <ul className="space-y-1.5 list-disc pl-5">
                <li>Your Firebase sign-in identity, profile record, and active presence</li>
                <li>Associated loans/transactions history, support tickets, waitlist entries, and telemetry logs</li>
                <li>Only an anonymized hashed audit record (no phone, name, or email) is retained to confirm completion</li>
              </ul>
              <p>
                Signed up with Google only (no phone number linked)? Delete directly inside the Android app under{" "}
                <span className="text-text-primary font-medium">Profile → Delete account &amp; data</span>, or email{" "}
                <a
                  href="mailto:support@creditbuddy.in?subject=Account%20Deletion%20Request"
                  className="underline text-text-primary"
                >
                  support@creditbuddy.in
                </a>
                .
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function DetailRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <span className="text-xs text-text-muted">{label}</span>
      <span className={`text-xs font-medium text-text-primary text-right ${mono ? "font-mono" : ""}`}>
        {value}
      </span>
    </div>
  );
}

function CountCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="p-3 rounded-xl border border-border bg-surface-elevated space-y-1">
      <p className="text-[11px] text-text-muted">{label}</p>
      <p className="font-mono text-base font-bold text-text-primary">{value}</p>
    </div>
  );
}
