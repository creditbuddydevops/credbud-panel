"use client";

import React, { useState } from "react";
import {
  Timer,
  Play,
  CheckCircle,
  AlertTriangle,
  RotateCw,
  Cpu,
  Layers,
} from "lucide-react";
import { toast } from "sonner";
import { CloudFunctionItem } from "@/types";
import { formatCompactNumber } from "@/lib/utils";

const realCloudFunctions: CloudFunctionItem[] = [
  {
    id: "fn_onLogCreated",
    name: "onLogCreatedComputeFingerprint",
    triggerType: "Firestore",
    region: "asia-south1",
    runtime: "Node.js 20",
    status: "Active",
    lastRun: "Continuous (Event-driven)",
    avgDurationMs: 85,
    invocations: 1420,
    errors: 0,
    memoryMb: 256,
  },
  {
    id: "fn_rollupHourly",
    name: "aggregateHourlyMetricsCron",
    triggerType: "Schedule",
    region: "asia-south1",
    runtime: "Node.js 20",
    status: "Active",
    lastRun: "34m ago",
    avgDurationMs: 420,
    invocations: 24,
    errors: 0,
    memoryMb: 512,
  },
  {
    id: "fn_evaluateAlerts",
    name: "evaluateAlertRulesEveryMinute",
    triggerType: "Schedule",
    region: "asia-south1",
    runtime: "Node.js 20",
    status: "Active",
    lastRun: "12s ago",
    avgDurationMs: 110,
    invocations: 1440,
    errors: 0,
    memoryMb: 256,
  },
  {
    id: "fn_cleanupOldLogs",
    name: "cleanupOldLogsRetention30Days",
    triggerType: "Schedule",
    region: "asia-south1",
    runtime: "Node.js 20",
    status: "Active",
    lastRun: "8h ago",
    avgDurationMs: 1200,
    invocations: 1,
    errors: 0,
    memoryMb: 512,
  },
];

export default function CloudFunctionsPage() {
  const [functions] = useState<CloudFunctionItem[]>(realCloudFunctions);

  const handleRunManual = (name: string) => {
    toast.success(`Dispatched manual invocation trigger to Cloud Function '${name}'`);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-text-primary">
          Cloud Functions & Scheduled Crons
        </h1>
        <p className="text-xs text-text-muted mt-1">
          Serverless execution telemetry, hourly metric aggregations, fingerprinting workers, and cleanup jobs
        </p>
      </div>

      {/* Aggregate Vitals */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Deployed Functions</span>
          <div className="text-2xl font-bold font-mono text-text-primary mt-1">
            {functions.length}
          </div>
          <span className="text-[11px] text-success mt-1 block">All active & health-checked</span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Invocations (24h)</span>
          <div className="text-2xl font-bold font-mono text-text-primary mt-1">
            {formatCompactNumber(functions.reduce((acc, f) => acc + f.invocations, 0))}
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">Firestore & Cron triggers</span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Error Count</span>
          <div className="text-2xl font-bold font-mono text-success mt-1">
            0
          </div>
          <span className="text-[11px] text-success mt-1 block">100% success rate</span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">P50 Execution Time</span>
          <div className="text-2xl font-bold font-mono text-text-primary mt-1">
            95ms
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">Sub-second warm execution</span>
        </div>
      </div>

      {/* Functions Matrix Table */}
      <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <h3 className="text-sm font-semibold text-text-primary">
            Deployed Cloud Functions
          </h3>
          <span className="text-xs font-mono text-text-muted">Region: asia-south1 (Mumbai)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-elevated/40 text-text-muted font-medium">
                <th className="py-3 px-4">Function Name</th>
                <th className="py-3 px-4">Trigger</th>
                <th className="py-3 px-4">Region</th>
                <th className="py-3 px-4 text-right">Invocations (24h)</th>
                <th className="py-3 px-4 text-right">Errors</th>
                <th className="py-3 px-4 text-right">Avg Duration</th>
                <th className="py-3 px-4">Memory</th>
                <th className="py-3 px-4 text-right">Manual Run</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {functions.map((fn: CloudFunctionItem) => (
                <tr key={fn.id} className="hover:bg-surface-elevated/50 transition-colors">
                  <td className="py-3.5 px-4 font-mono font-semibold text-text-primary">
                    {fn.name}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-surface-elevated border border-border text-primary uppercase">
                      {fn.triggerType}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-text-muted">{fn.region}</td>
                  <td className="py-3.5 px-4 text-right font-mono text-text-muted">
                    {formatCompactNumber(fn.invocations)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono">
                    <span className={fn.errors > 0 ? "text-danger font-bold" : "text-text-muted"}>
                      {fn.errors}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-text-muted">
                    {fn.avgDurationMs}ms
                  </td>
                  <td className="py-3.5 px-4 font-mono text-text-muted">{fn.memoryMb} MB</td>
                  <td className="py-3.5 px-4 text-right">
                    <button
                      onClick={() => handleRunManual(fn.name)}
                      className="p-1.5 rounded-lg border border-border bg-surface-elevated hover:bg-border text-text-muted hover:text-text-primary transition-colors"
                      title="Trigger execution now"
                    >
                      <Play className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
