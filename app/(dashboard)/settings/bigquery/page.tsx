"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Database,
  CheckCircle,
  AlertTriangle,
  XCircle,
  ExternalLink,
  Copy,
  Check,
  RefreshCw,
  Terminal,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

export default function BigQuerySettingsPage() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const { data: statusRes, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["bq-status"],
    queryFn: async () => {
      const res = await fetch("/api/bq/status");
      if (!res.ok) throw new Error("Failed to test BigQuery status");
      return res.json();
    },
  });

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(id);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const isConfigured = statusRes?.configured;
  const datasets = statusRes?.datasets || [];
  const integrations = statusRes?.integrations || {};

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-text-primary">
              BigQuery Dual-Source Integration
            </h1>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-primary/15 text-primary border border-primary/25">
              Enterprise Data Layer
            </span>
          </div>
          <p className="text-xs text-text-muted mt-1">
            Connect Google Cloud BigQuery exports for Crashlytics, GA4 Analytics, and Performance Monitoring
          </p>
        </div>

        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-border bg-surface hover:bg-surface-elevated text-text-primary transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin text-primary" : ""}`} />
          <span>Test Connection</span>
        </button>
      </div>

      {/* Connection Status Card */}
      <div className="p-5 rounded-2xl border border-border bg-surface shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${isConfigured ? "bg-success/15 text-success" : "bg-warning/15 text-warning"}`}>
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-text-primary">
                Google Cloud BigQuery Client
              </h3>
              <p className="text-xs text-text-muted">
                Target Project: <span className="font-mono text-text-primary">{statusRes?.projectId || "creditbuddy-main"}</span> ({statusRes?.location || "US"})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isConfigured ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-success/10 text-success border border-success/30">
                <CheckCircle className="w-3.5 h-3.5" />
                <span>Service Account Authenticated</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-warning/10 text-warning border border-warning/30">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Credentials Needed</span>
              </span>
            )}
          </div>
        </div>

        {/* Export Pipeline Status Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
          {/* Crashlytics */}
          <div className="p-3.5 rounded-xl border border-border bg-surface-elevated space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-text-primary">Crashlytics Export</span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${integrations.crashlytics?.enabled ? "bg-success/15 text-success" : "bg-warning/15 text-warning"}`}>
                {integrations.crashlytics?.status || "Pending Export"}
              </span>
            </div>
            <p className="text-[11px] text-text-muted">
              Target dataset: <span className="font-mono">{integrations.crashlytics?.dataset || "firebase_crashlytics"}</span>
            </p>
          </div>

          {/* GA4 */}
          <div className="p-3.5 rounded-xl border border-border bg-surface-elevated space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-text-primary">GA4 Analytics Export</span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${integrations.analytics?.enabled ? "bg-success/15 text-success" : "bg-warning/15 text-warning"}`}>
                {integrations.analytics?.status || "Pending Export"}
              </span>
            </div>
            <p className="text-[11px] text-text-muted">
              Target dataset: <span className="font-mono">{integrations.analytics?.dataset || "analytics_creditbuddy"}</span>
            </p>
          </div>

          {/* Performance */}
          <div className="p-3.5 rounded-xl border border-border bg-surface-elevated space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-text-primary">Performance Export</span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${integrations.performance?.enabled ? "bg-success/15 text-success" : "bg-warning/15 text-warning"}`}>
                {integrations.performance?.status || "Pending Export"}
              </span>
            </div>
            <p className="text-[11px] text-text-muted">
              Target dataset: <span className="font-mono">{integrations.performance?.dataset || "firebase_performance"}</span>
            </p>
          </div>
        </div>

        {datasets.length === 0 && (
          <div className="p-3 bg-surface rounded-xl border border-border text-xs text-text-muted flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-text-primary block">Zero BigQuery export datasets found yet</span>
              Firebase Console export linking takes between 4 to 24 hours for Google Cloud to generate the initial partitioned datasets. Once the first export job completes, this card will turn green automatically.
            </div>
          </div>
        )}
      </div>

      {/* Setup Guide Steps */}
      <div className="p-5 rounded-2xl border border-border bg-surface shadow-sm space-y-6">
        <div>
          <h3 className="text-base font-semibold text-text-primary">
            Firebase & BigQuery Integration Checklist
          </h3>
          <p className="text-xs text-text-muted">
            Follow these 5 steps in the Firebase and Google Cloud consoles to enable automatic telemetry ingestion
          </p>
        </div>

        <div className="space-y-4 text-xs">
          {/* Step 1 */}
          <div className="p-4 rounded-xl border border-border bg-surface-elevated space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-text-primary text-sm">
                1. Upgrade Firebase Project to Blaze Plan
              </span>
              <a
                href="https://console.firebase.google.com/project/creditbuddy-main/usage/details"
                target="_blank"
                rel="noreferrer"
                className="text-primary hover:underline flex items-center gap-1 text-[11px]"
              >
                <span>Firebase Pricing</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <p className="text-text-muted leading-relaxed">
              Google Cloud BigQuery export requires the pay-as-you-go Blaze plan. BigQuery includes a generous free tier of 10 GB storage and 1 TB queries per month.
            </p>
          </div>

          {/* Step 2 */}
          <div className="p-4 rounded-xl border border-border bg-surface-elevated space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-text-primary text-sm">
                2. Link Crashlytics & Analytics in Firebase Console
              </span>
              <a
                href="https://console.firebase.google.com/project/creditbuddy-main/settings/integrations"
                target="_blank"
                rel="noreferrer"
                className="text-primary hover:underline flex items-center gap-1 text-[11px]"
              >
                <span>Firebase Integrations</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <p className="text-text-muted leading-relaxed">
              Navigate to <strong>Project Settings &rarr; Integrations &rarr; BigQuery &rarr; Link</strong>. Check the boxes for <strong>Crashlytics</strong> and <strong>Google Analytics</strong>. Enable streaming export if real-time sub-minute updates are desired.
            </p>
          </div>

          {/* Step 3 */}
          <div className="p-4 rounded-xl border border-border bg-surface-elevated space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-text-primary text-sm">
                3. Verify Google Cloud IAM Roles
              </span>
              <a
                href="https://console.cloud.google.com/iam-admin/iam?project=creditbuddy-main"
                target="_blank"
                rel="noreferrer"
                className="text-primary hover:underline flex items-center gap-1 text-[11px]"
              >
                <span>GCP IAM Console</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <p className="text-text-muted leading-relaxed">
              Verify your service account (<span className="font-mono text-text-primary">firebase-adminsdk-fbsvc@creditbuddy-main.iam.gserviceaccount.com</span>) has these two roles:
            </p>
            <div className="flex items-center gap-2 pt-1 font-mono text-[11px]">
              <span className="px-2 py-1 rounded bg-surface border border-border text-primary font-bold">
                roles/bigquery.jobUser
              </span>
              <span className="px-2 py-1 rounded bg-surface border border-border text-primary font-bold">
                roles/bigquery.dataViewer
              </span>
            </div>
          </div>

          {/* Step 4: Schema discovery command */}
          <div className="p-4 rounded-xl border border-border bg-surface-elevated space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-text-primary text-sm">
                4. Inspect Export Datasets via CLI
              </span>
              <button
                onClick={() => handleCopy("npx tsx scripts/discover-bq-schema.ts", "cli")}
                className="text-text-muted hover:text-text-primary flex items-center gap-1 text-[11px]"
              >
                {copiedKey === "cli" ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                <span>Copy Command</span>
              </button>
            </div>
            <p className="text-text-muted">
              Run this script in your terminal at any time to discover tables and schema types:
            </p>
            <div className="p-2.5 rounded-lg bg-background font-mono text-xs text-text-primary border border-border flex items-center justify-between">
              <span>npx tsx scripts/discover-bq-schema.ts</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
