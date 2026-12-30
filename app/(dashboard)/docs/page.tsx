"use client";

import React, { useState } from "react";
import {
  Code,
  Copy,
  Check,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Database,
  ShieldCheck,
  Terminal,
  Layers,
} from "lucide-react";
import { toast } from "sonner";
import { useHealthCheck } from "@/hooks/queries/useHealthCheck";
import { formatDistanceToNow, parseISO } from "date-fns";

export default function DocsSetupPage() {
  const [copiedSection, setCopiedSection] = useState<string | null>(null);
  const { data: health, isLoading, isRefetching, refetch } = useHealthCheck();

  const copyCode = (id: string, code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedSection(id);
    toast.success("Code snippet copied to clipboard");
    setTimeout(() => setCopiedSection(null), 2000);
  };

  const okHttpCode = `// PulseOkHttpInterceptor.kt
class PulseOkHttpInterceptor(private val apiKey: String) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        val startNs = System.nanoTime()
        var response: Response? = null
        var exception: Exception? = null

        try {
            response = chain.proceed(request)
            return response
        } catch (e: Exception) {
            exception = e
            throw e
        } finally {
            val durationMs = (System.nanoTime() - startNs) / 1_000_000
            AppLogger.logApiCall(
                method = request.method,
                url = request.url.encodedPath,
                statusCode = response?.code ?: 0,
                durationMs = durationMs,
                exception = exception?.message
            )
        }
    }
}`;

  const setAdminScriptCode = `# Run the built-in admin claim script:
npx tsx scripts/set-admin.ts your-email@company.com

# Verify custom claims in Firebase Auth:
# { "role": "Owner", "admin": true }`;

  const collections = [
    {
      id: "app_logs",
      name: "App Logs",
      desc: "Client crash, warning, info, and network logs",
      status: health?.collections?.app_logs,
    },
    {
      id: "events",
      name: "Events",
      desc: "Telemetry, feature usage, and conversion events",
      status: health?.collections?.events,
    },
    {
      id: "sessions",
      name: "Sessions",
      desc: "User engagement, duration, and session paths",
      status: health?.collections?.sessions,
    },
    {
      id: "presence",
      name: "Presence",
      desc: "Live heartbeats and active user tracking",
      status: health?.collections?.presence,
    },
  ];

  return (
    <div className="space-y-6 pb-16 max-w-6xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-text-primary">
          System Setup & Android Ingestion
        </h1>
        <p className="text-sm text-text-muted mt-1">
          Verify Firebase pipeline connectivity and integrate the production Kotlin telemetry client
        </p>
      </div>

      {/* Live Ingestion Health Checker */}
      <div className="p-6 rounded-2xl border border-border bg-surface space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                health?.configured && health?.firestoreConnected
                  ? "bg-success/15 text-success"
                  : health?.configured
                  ? "bg-warning/15 text-warning"
                  : "bg-danger/15 text-danger"
              }`}
            >
              {health?.configured && health?.firestoreConnected ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : health?.configured ? (
                <AlertTriangle className="w-5 h-5" />
              ) : (
                <XCircle className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2">
                Firebase Pipeline Health Check
                {health?.configured ? (
                  <span className="text-[11px] font-normal px-2 py-0.5 rounded-full bg-success/10 text-success border border-success/20">
                    Service Account Configured
                  </span>
                ) : (
                  <span className="text-[11px] font-normal px-2 py-0.5 rounded-full bg-danger/10 text-danger border border-danger/20">
                    Credentials Missing
                  </span>
                )}
              </h3>
              <p className="text-xs text-text-muted mt-0.5">
                {health?.message || "Validating connection to Firestore and Firebase Auth..."}
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              refetch();
              toast.info("Re-testing Firebase pipeline connection...");
            }}
            disabled={isLoading || isRefetching}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-surface-elevated hover:bg-border/60 border border-border text-xs font-semibold text-text-primary transition-colors disabled:opacity-50 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefetching ? "animate-spin" : ""}`} />
            <span>Test Connection</span>
          </button>
        </div>

        {/* Collection Status Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-border/60">
          {collections.map((col) => {
            const hasData = Boolean(col.status?.latest);
            const isActive = Boolean(col.status?.active24h);

            return (
              <div
                key={col.id}
                className="p-3.5 rounded-xl border border-border/80 bg-background/50 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-text-primary font-mono">
                    {col.name}
                  </span>
                  <span
                    className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${
                      isActive
                        ? "bg-success/15 text-success"
                        : hasData
                        ? "bg-warning/15 text-warning"
                        : "bg-surface-elevated text-text-muted"
                    }`}
                  >
                    {isActive ? "Active (<24h)" : hasData ? "Stale (>24h)" : "Empty"}
                  </span>
                </div>
                <p className="text-[11px] text-text-muted line-clamp-1">{col.desc}</p>
                <div className="text-[11px] font-mono text-text-secondary pt-1 border-t border-border/40">
                  {col.status?.latest ? (
                    <span>
                      Latest:{" "}
                      {formatDistanceToNow(parseISO(col.status.latest), { addSuffix: true })}
                    </span>
                  ) : (
                    <span className="text-text-muted italic">No records yet</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Services Status */}
        <div className="flex flex-wrap items-center gap-4 text-xs pt-1 text-text-muted">
          <div className="flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-primary" />
            <span>Firestore:</span>
            <span
              className={`font-semibold ${
                health?.firestoreConnected ? "text-success" : "text-text-muted"
              }`}
            >
              {health?.firestoreConnected ? "Connected" : "Disconnected"}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-accent" />
            <span>Auth Admin:</span>
            <span
              className={`font-semibold ${
                health?.authConnected ? "text-success" : "text-text-muted"
              }`}
            >
              {health?.authConnected ? "Connected" : "Disconnected"}
            </span>
          </div>
        </div>
      </div>

      {/* Step 1: OkHttp Interceptor */}
      <div className="p-6 rounded-2xl border border-border bg-surface space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Code className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-semibold text-text-primary">
              Step 1: Install OkHttp Telemetry Interceptor
            </h3>
          </div>
          <button
            onClick={() => copyCode("okhttp", okHttpCode)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary hover:bg-border/60 transition-colors"
          >
            {copiedSection === "okhttp" ? (
              <Check className="w-3.5 h-3.5 text-success" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedSection === "okhttp" ? "Copied" : "Copy Kotlin"}</span>
          </button>
        </div>
        <p className="text-xs text-text-muted leading-relaxed">
          Attach this interceptor to your app central <code className="font-mono text-[11px] text-text-primary">OkHttpClient.Builder</code> to automatically record API latencies, HTTP status codes, and network errors directly into Firestore <code className="font-mono text-[11px] text-text-primary">app_logs</code>.
        </p>
        <pre className="p-4 rounded-xl bg-surface-elevated border border-border text-xs font-mono text-text-primary overflow-x-auto leading-relaxed">
          <code>{okHttpCode}</code>
        </pre>
      </div>

      {/* Step 2: Custom Admin Claim Script */}
      <div className="p-6 rounded-2xl border border-border bg-surface space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-accent" />
            <h3 className="text-sm font-semibold text-text-primary">
              Step 2: Assign Admin Privileges to Dashboard Users
            </h3>
          </div>
          <button
            onClick={() => copyCode("admin", setAdminScriptCode)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary hover:bg-border/60 transition-colors"
          >
            {copiedSection === "admin" ? (
              <Check className="w-3.5 h-3.5 text-success" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedSection === "admin" ? "Copied" : "Copy Command"}</span>
          </button>
        </div>
        <p className="text-xs text-text-muted leading-relaxed">
          To manage team permissions, grant custom claims (<code className="font-mono text-[11px] text-text-primary">role: &quot;Owner&quot;, admin: true</code>) to any dashboard account using the workspace admin utility script:
        </p>
        <pre className="p-4 rounded-xl bg-surface-elevated border border-border text-xs font-mono text-text-primary overflow-x-auto leading-relaxed">
          <code>{setAdminScriptCode}</code>
        </pre>
      </div>

      {/* Step 3: Required Compound Indexes */}
      <div className="p-6 rounded-2xl border border-border bg-surface space-y-3">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-semibold text-text-primary">
            Step 3: Deploy Firestore Compound Indexes
          </h3>
        </div>
        <p className="text-xs text-text-muted leading-relaxed">
          The indexes defined in <code className="font-mono text-[11px] text-text-primary">firestore.indexes.json</code> optimize queries for error fingerprint grouping, session duration aggregates, and log level filtering. Deploy them to your Firebase project:
        </p>
        <pre className="p-4 rounded-xl bg-surface-elevated border border-border text-xs font-mono text-text-primary overflow-x-auto">
          <code>firebase deploy --only firestore:indexes</code>
        </pre>
      </div>
    </div>
  );
}
