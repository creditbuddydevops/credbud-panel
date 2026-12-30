"use client";

import React from "react";
import Link from "next/link";
import { Activity, CheckCircle2, AlertTriangle, ArrowLeft } from "lucide-react";

const components = [
  { name: "Mobile Authentication & Biometrics", uptime: "99.98%", status: "Operational" },
  { name: "UPI Payment Mandates Switch", uptime: "99.92%", status: "Operational" },
  { name: "Credit Score Bureau Ingestion", uptime: "99.85%", status: "Degraded" },
  { name: "Push Notifications (FCM Dispatch)", uptime: "100.0%", status: "Operational" },
  { name: "Cloud Functions & Scheduled Crons", uptime: "99.99%", status: "Operational" },
];

export default function PublicStatusPage() {
  return (
    <div className="min-h-screen bg-background text-text-primary p-6 md:p-12">
      <div className="max-w-3xl mx-auto space-y-8">
        {/* Brand & Status Banner */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-primary text-white flex items-center justify-center">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold tracking-tight">Pulse Status</h1>
              <span className="text-xs text-text-muted">CredBud Android Platform Services</span>
            </div>
          </div>

          <Link
            href="/"
            className="flex items-center gap-1.5 text-xs text-text-muted hover:text-text-primary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Admin Console</span>
          </Link>
        </div>

        {/* Global Operational Header */}
        <div className="p-6 rounded-2xl border border-success/30 bg-success/10 flex items-center gap-4">
          <CheckCircle2 className="w-8 h-8 text-success shrink-0" />
          <div>
            <h2 className="text-base font-bold text-success">All Core Systems Operational</h2>
            <p className="text-xs text-text-muted mt-0.5">
              Automated health monitors report normal telemetry and sub-second transaction throughput across all edge gateways.
            </p>
          </div>
        </div>

        {/* Component Health Bars */}
        <div className="p-6 rounded-2xl border border-border bg-surface shadow-sm space-y-4">
          <h3 className="text-sm font-semibold text-text-primary">System Components</h3>

          <div className="divide-y divide-border">
            {components.map((c) => (
              <div key={c.name} className="py-4 flex items-center justify-between gap-4 text-xs">
                <div>
                  <span className="font-semibold text-text-primary block">{c.name}</span>
                  <span className="text-text-muted font-mono text-[11px] mt-0.5 block">
                    90-day uptime: {c.uptime}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      c.status === "Operational" ? "bg-success" : "bg-warning"
                    }`}
                  />
                  <span className="font-medium text-text-primary">{c.status}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Past Incidents */}
        <div className="p-6 rounded-2xl border border-border bg-surface shadow-sm space-y-4">
          <h3 className="text-sm font-semibold text-text-primary">Past Incidents (Last 30 Days)</h3>
          <div className="space-y-4 text-xs">
            <div className="border-l-2 border-primary pl-4 space-y-1">
              <span className="text-text-muted font-mono text-[10px]">October 15, 2026</span>
              <h4 className="font-semibold text-text-primary">SMS OTP Delivery Latency</h4>
              <p className="text-text-muted">
                Resolved &bull; Telecom route latency caused brief OTP delays. Secondary route restored delivery times under 4 seconds.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
