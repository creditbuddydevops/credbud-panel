"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  ArrowRight,
  Lock,
  Mail,
  ShieldCheck,
  AlertCircle,
  SlidersHorizontal,
  Radio,
} from "lucide-react";
import { toast } from "sonner";
import {
  auth,
  googleProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  signOut,
} from "@/lib/firebaseClient";

type AuthMode = "password" | "google";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get("redirect") || "/";
  const safeRedirect =
    rawRedirect.startsWith("/") && !rawRedirect.startsWith("//") ? rawRedirect : "/";

  const [authMode, setAuthMode] = useState<AuthMode>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const exchangeTokenForSession = async (idToken: string) => {
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ idToken }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      await signOut(auth).catch(() => {});
      throw new Error(data.error || "Sign-in denied. Verify admin claim on creditbuddy-main.");
    }

    toast.success("Password verified. Complete 2-step verification.");
    const nextUrl = `/verify-2fa?redirect=${encodeURIComponent(safeRedirect)}`;
    router.push(nextUrl);
    router.refresh();
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setIsLoading(true);

    try {
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      const idToken = await credential.user.getIdToken(true);
      await exchangeTokenForSession(idToken);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      let msg = err instanceof Error ? err.message : "Authentication failed.";
      if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
        msg = "Invalid email or password.";
      } else if (code === "auth/too-many-requests") {
        msg = "Too many failed attempts. Try again later.";
      } else if (code === "auth/invalid-api-key") {
        msg = "Web Firebase API key is missing or misconfigured for creditbuddy-main.";
      }
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg("");
    setIsLoading(true);

    try {
      const result = await signInWithPopup(auth, googleProvider);
      const idToken = await result.user.getIdToken(true);
      await exchangeTokenForSession(idToken);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === "auth/popup-closed-by-user") {
        setErrorMsg("Google sign-in popup was closed.");
      } else if (code === "auth/popup-blocked") {
        setErrorMsg("Browser blocked the Google sign-in popup. Allow popups for this site and try again.");
      } else if (code === "auth/cancelled-popup-request") {
        setErrorMsg("Another Google sign-in popup is already open. Close it and try again.");
      } else if (code === "auth/unauthorized-domain") {
        setErrorMsg("Add this domain under Authentication → Settings → Authorized domains in creditbuddy-main.");
      } else if (code === "auth/invalid-api-key") {
        setErrorMsg("Web Firebase API key is missing or misconfigured for creditbuddy-main.");
      } else {
        const msg = err instanceof Error ? err.message : "Google authentication failed.";
        setErrorMsg(msg);
        toast.error(msg);
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-background text-text-primary flex">
      {/* Left editorial brand panel */}
      <div className="hidden lg:flex w-1/2 flex-col justify-between p-12 border-r border-border bg-surface">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-lime text-brand-carbon">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display text-lg font-extrabold tracking-tight leading-none">
              Creditbuddy
            </p>
            <p className="font-mono text-[11px] text-text-muted mt-1">
              control &bull; creditbuddy-main
            </p>
          </div>
        </div>

        <div className="max-w-lg space-y-6">
          <h1 className="font-display text-5xl font-extrabold tracking-[-0.04em] leading-[1.05]">
            Run every screen{" "}
            <span className="font-serif italic font-normal text-brand-lavender">
              without
            </span>{" "}
            shipping an APK.
          </h1>
          <p className="text-sm text-text-muted leading-relaxed max-w-md">
            One secured console for festival themes, banners, sponsor ads, loan product launches,
            reward wheels, academy lessons, complaints, and live Android telemetry.
          </p>

          <div className="grid grid-cols-1 gap-4 pt-4">
            <div className="flex items-start gap-3 p-4 rounded-xl border border-border bg-surface-elevated">
              <div className="h-8 w-8 rounded-lg bg-brand-lime text-brand-carbon flex items-center justify-center shrink-0">
                <SlidersHorizontal className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold">Live remote control</p>
                <p className="text-xs text-text-muted mt-0.5">
                  Push themes, copy, loan limits, ads, and quizzes straight to Firestore listeners.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-4 rounded-xl border border-border bg-surface-elevated">
              <div className="h-8 w-8 rounded-lg bg-brand-lavender text-brand-carbon flex items-center justify-center shrink-0">
                <Radio className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold">Single project telemetry</p>
                <p className="text-xs text-text-muted mt-0.5">
                  Users, loans, crashes, logs, and complaints share the same Firebase project.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-4 rounded-xl border border-border bg-surface-elevated">
              <div className="h-8 w-8 rounded-lg border border-border bg-surface text-brand-lime flex items-center justify-center shrink-0">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold">Fail-closed admin sessions</p>
                <p className="text-xs text-text-muted mt-0.5">
                  Every API requires a verified, revocation-checked Firebase admin claim and writes audit logs.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-text-muted font-mono">
          <span>Project: creditbuddy-main</span>
          <span>RBAC &bull; Audit Logged</span>
        </div>
      </div>

      {/* Right auth panel */}
      <div className="flex flex-1 items-center justify-center p-8">
        <div className="w-full max-w-md space-y-8">
          <div className="flex lg:hidden items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-lime text-brand-carbon">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-lg font-extrabold leading-none">Creditbuddy</p>
              <p className="font-mono text-[11px] text-text-muted mt-1">control console</p>
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="font-display text-3xl font-extrabold tracking-[-0.03em]">
              Sign in to control
            </h2>
            <p className="text-sm text-text-muted">
              Only Firebase accounts with the <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-surface-elevated border border-border">admin: true</code> claim can enter.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl border border-border bg-surface">
            <button
              type="button"
              onClick={() => {
                setAuthMode("password");
                setErrorMsg("");
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                authMode === "password"
                  ? "bg-brand-lime text-brand-carbon"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              Email &amp; password
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode("google");
                setErrorMsg("");
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                authMode === "google"
                  ? "bg-brand-lime text-brand-carbon"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              Google account
            </button>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-danger/40 bg-danger/10 text-danger text-xs">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{errorMsg}</p>
            </div>
          )}

          {authMode === "password" ? (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="admin-email" className="block text-xs font-medium text-text-primary">
                  Work email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-text-muted" />
                  <input
                    id="admin-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 pl-10 text-sm text-text-primary focus:border-brand-lime focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-password" className="block text-xs font-medium text-text-primary">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-text-muted" />
                  <input
                    id="admin-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 pl-10 text-sm text-text-primary focus:border-brand-lime focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-brand-lime text-brand-carbon font-semibold text-sm py-3 hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50"
              >
                <span>{isLoading ? "Verifying credentials..." : "Sign in"}</span>
                {!isLoading && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-text-muted leading-relaxed">
                Continue with your authorized Google account registered under Firebase project{" "}
                <span className="font-mono text-text-primary">creditbuddy-main</span>.
              </p>
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={isLoading}
                className="w-full flex items-center justify-center gap-3 rounded-xl border border-border bg-surface hover:bg-surface-elevated active:scale-[0.98] text-sm font-semibold py-3 transition-all disabled:opacity-50"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>{isLoading ? "Opening Google sign-in..." : "Continue with Google"}</span>
              </button>
            </div>
          )}

          <div className="p-4 rounded-xl border border-border bg-surface text-xs text-text-muted space-y-1.5">
            <p className="font-semibold text-text-primary">First-time setup</p>
            <p className="leading-relaxed">
              Grant your account admin access once by running{" "}
              <code className="font-mono text-[11px] text-text-primary">scripts/set-admin.ts</code>{" "}
              against <code className="font-mono text-[11px] text-text-primary">creditbuddy-main</code>.
              After signing in, enable TOTP 2FA under Settings.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full bg-background flex items-center justify-center text-sm text-text-muted">
          Loading sign-in...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
