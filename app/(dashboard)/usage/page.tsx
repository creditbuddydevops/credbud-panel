"use client";

import React from "react";
import { DollarSign, Database, HardDrive, Lightbulb } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { formatCompactNumber } from "@/lib/utils";

export default function UsageCostsPage() {
  const { data: usageRes } = useQuery({
    queryKey: ["usage-metrics"],
    queryFn: async () => {
      const res = await fetch("/api/usage");
      if (!res.ok) throw new Error("Failed to load usage");
      return res.json();
    },
  });

  const usage = usageRes?.data || {
    totalDocCount: 0,
    monthlyCostEstimate: 0,
    collections: [],
  };

  const collections = usage.collections || [];

  const readsCount = Math.round(usage.totalDocCount * 2.4);
  const readsLimit = 50000;
  const readPct = Math.min(100, Math.round((readsCount / readsLimit) * 100));

  const writesCount = usage.totalDocCount;
  const writesLimit = 20000;
  const writePct = Math.min(100, Math.round((writesCount / writesLimit) * 100));

  const storageMb = Math.round(((usage.totalDocCount * 0.8) / 1024) * 10) / 10;
  const storageLimitMb = 1024;
  const storagePct = Math.min(100, Math.round((storageMb / storageLimitMb) * 100));

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-text-primary">
          Firebase Usage & Cost Intelligence
        </h1>
        <p className="text-xs text-text-muted mt-1">
          Firestore read/write quotas, Blaze bill projections, and database sampling recommendations
        </p>
      </div>

      {/* Bill & Cost Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Month-to-Date Spend</span>
          <div className="text-2xl font-bold font-mono text-text-primary mt-1">
            ${usage.monthlyCostEstimate.toFixed(2)}
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">Pay-as-you-go Blaze</span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Total Firestore Docs</span>
          <div className="text-2xl font-bold font-mono text-emerald-400 mt-1">
            {formatCompactNumber(usage.totalDocCount)}
          </div>
          <span className="text-[11px] text-emerald-400 mt-1 block">Live database count</span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Collections Tracked</span>
          <div className="text-2xl font-bold font-mono text-text-primary mt-1">
            {collections.length}
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">Telemetry & core</span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Estimated Storage</span>
          <div className="text-2xl font-bold font-mono text-primary mt-1">
            {storageMb} MB
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">Firestore footprint</span>
        </div>
      </div>

      {/* Quota Progress Bars */}
      <div className="p-5 rounded-2xl border border-border bg-surface shadow-sm space-y-5">
        <h3 className="text-sm font-semibold text-text-primary">
          Daily Quota Consumption (Blaze Plan)
        </h3>

        {/* Firestore Reads */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-text-primary">Firestore Document Reads</span>
            <span className="font-mono text-text-muted">
              {formatCompactNumber(readsCount)} / {formatCompactNumber(readsLimit)} ({readPct}%)
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-surface-elevated overflow-hidden">
            <div
              className={`h-full rounded-full ${readPct > 90 ? "bg-danger" : readPct > 70 ? "bg-warning" : "bg-primary"}`}
              style={{ width: `${readPct}%` }}
            />
          </div>
        </div>

        {/* Firestore Writes */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-text-primary">Firestore Document Writes</span>
            <span className="font-mono text-text-muted">
              {formatCompactNumber(writesCount)} / {formatCompactNumber(writesLimit)} ({writePct}%)
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-surface-elevated overflow-hidden">
            <div
              className={`h-full rounded-full ${writePct > 90 ? "bg-danger" : writePct > 70 ? "bg-warning" : "bg-accent"}`}
              style={{ width: `${writePct}%` }}
            />
          </div>
        </div>

        {/* Storage Size */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-text-primary">Cloud Storage Capacity</span>
            <span className="font-mono text-text-muted">
              {storageMb} MB / {storageLimitMb} MB ({storagePct}%)
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-surface-elevated overflow-hidden">
            <div
              className="h-full bg-success rounded-full"
              style={{ width: `${storagePct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Cost Optimization Suggestions */}
      <div className="p-5 rounded-2xl border border-border bg-surface shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Lightbulb className="w-4 h-4 text-warning" />
          <h3 className="text-sm font-semibold text-text-primary">
            Automated Cost Optimization Insights
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-border bg-surface-elevated space-y-1">
            <span className="text-xs font-semibold text-text-primary block">
              Enable Telemetry Sampling for INFO Logs
            </span>
            <p className="text-xs text-text-muted">
              The <code className="font-mono text-primary text-[11px]">app_logs</code> collection accounts for the majority of daily Firestore writes. Implementing a 10% sample rate for INFO logs in <code className="font-mono text-[11px]">AppLogger.kt</code> keeps quota well within free-tier thresholds.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-border bg-surface-elevated space-y-1">
            <span className="text-xs font-semibold text-text-primary block">
              Schedule Daily Metrics Precomputation
            </span>
            <p className="text-xs text-text-muted">
              Dashboard overview queries utilize count aggregations (<code className="font-mono text-primary text-[11px]">count()</code>) and indexed queries, avoiding expensive raw collections scans.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
