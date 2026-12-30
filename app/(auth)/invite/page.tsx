"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ShieldCheck, AlertCircle, Lock, Mail, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import {
  auth,
  googleProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  signOut,
} from "@/lib/firebaseClient";
import { createUserWithEmailAndPassword, sendEmailVerification } from "firebase/auth";

interface InviteMeta {
  maskedEmail: string;
  displayName: string;
  role: string;
  invitedByEmail: string;
  expiresAt: string;
}

function InviteInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [meta, setMeta] = useState<InviteMeta | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isNewAccount, setIsNewAccount] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) {
      setErrorMsg("Missing invitation token.");
      return;
    }
    fetch(`/api/team/invite?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Invalid invitation");
        setMeta(data.data);
      })
      .catch((err) => setErrorMsg(err instanceof Error ? err.message : "Invitation invalid"));
  }, [token]);

  const acceptWithIdToken = async (idToken: string) => {
    const res = await fetch("/api/team/invite/accept", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ token, idToken }),
    });
    const data = await res.json();
    if (!res.ok) {
      await signOut(auth).catch(() => {});
      throw new Error(data.error || "Could not accept invitation");
    }
    toast.success("Invitation accepted. Set up 2-step verification to continue.");
    router.push("/verify-2fa");
    router.refresh();
  };

  const handleGoogle = async () => {
    setErrorMsg("");
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const idToken = await result.user.getIdToken(true);
      await acceptWithIdToken(idToken);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === "auth/popup-closed-by-user") {
        setErrorMsg("Google sign-in popup was closed.");
      } else if (code === "auth/popup-blocked") {
        setErrorMsg("Browser blocked the Google sign-in popup. Allow popups for this site and try again.");
      } else if (code === "auth/cancelled-popup-request") {
        setErrorMsg("Another Google sign-in popup is already open. Close it and try again.");
      } else {
        setErrorMsg(err instanceof Error ? err.message : "Google sign-in failed");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);
    try {
      const cred = isNewAccount
        ? await createUserWithEmailAndPassword(auth, email.trim(), password)
        : await signInWithEmailAndPassword(auth, email.trim(), password);
      if (!cred.user.emailVerified) {
        await sendEmailVerification(cred.user).catch(() => {});
        await signOut(auth).catch(() => {});
        throw new Error(
          "We sent a verification link to your email. Verify your email first, then sign in again (or use Google sign-in above)."
        );
      }
      const idToken = await cred.user.getIdToken(true);
      await acceptWithIdToken(idToken);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-background text-text-primary flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-border bg-surface p-8 space-y-6">
        <div className="space-y-2">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-lime text-brand-carbon">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            Accept team invitation
          </h1>
          {meta && (
            <p className="text-xs text-text-muted leading-relaxed">
              Invited by <span className="font-mono text-text-primary">{meta.invitedByEmail}</span>{" "}
              as <span className="font-mono text-brand-lime">{meta.role}</span> for{" "}
              <span className="font-mono text-text-primary">{meta.maskedEmail}</span>.
            </p>
          )}
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-danger/40 bg-danger/10 text-danger text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <p>{errorMsg}</p>
          </div>
        )}

        {meta && (
          <div className="space-y-4">
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogle}
              className="w-full rounded-xl border border-border bg-surface-elevated hover:bg-border/60 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50"
            >
              Continue with invited Google account
            </button>

            <div className="text-center text-[11px] font-mono text-text-muted">or email &amp; password</div>

            <form onSubmit={handleEmailAuth} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium">Invited email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-text-muted" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@domain.com"
                    className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 pl-9 text-sm"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-text-muted" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 pl-9 text-sm"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-text-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={isNewAccount}
                  onChange={(e) => setIsNewAccount(e.target.checked)}
                />
                Create a new Firebase account for this email
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                {loading ? "Joining..." : "Accept & set up 2FA"}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

export default function InvitePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full bg-background flex items-center justify-center text-sm text-text-muted">
          Loading invitation...
        </div>
      }
    >
      <InviteInner />
    </Suspense>
  );
}
