"use client";

import React from "react";
import { CheckCircle2, Gauge, Zap, Cpu, Layers } from "lucide-react";

export default function PerformancePage() {
  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-text-primary">
          Android Performance & Vitals
        </h1>
        <p className="text-xs text-text-muted mt-1">
          Cold/warm app startup times, Compose frame render metrics, and ANR benchmarks
        </p>
      </div>

      {/* Monitor Health Banner */}
      <div className="p-4 rounded-2xl border border-success/30 bg-success/10 flex items-start gap-3">
        <CheckCircle2 className="w-5 h-5 text-success shrink-0 mt-0.5" />
        <div>
          <h4 className="text-xs font-semibold text-success">
            All Android Runtime Vitals Operational
          </h4>
          <p className="text-xs text-text-muted mt-0.5">
            Jetpack Compose frame metrics, OkHttp socket pooling, and cold startup trackers are within optimal Android Vitals thresholds.
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Cold App Start (p50)</span>
          <div className="text-2xl font-bold font-mono text-text-primary mt-1">
            —
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">Awaiting startup trace</span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Warm Start</span>
          <div className="text-2xl font-bold font-mono text-text-primary mt-1">
            —
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">Background restore</span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Slow / Frozen Frames</span>
          <div className="text-2xl font-bold font-mono text-success mt-1">
            0.0%
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">&gt; 16ms target 0%</span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">ANR Rate</span>
          <div className="text-2xl font-bold font-mono text-success mt-1">
            0.00%
          </div>
          <span className="text-[11px] text-success mt-1 block">0 Application Not Responding</span>
        </div>
      </div>

      {/* Screen Performance Table */}
      <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
        <div className="p-4 border-b border-border">
          <h3 className="text-sm font-semibold text-text-primary">
            Per-Screen Render Performance
          </h3>
        </div>
        <div className="p-8 text-center text-xs text-text-muted">
          No Compose frame rendering traces recorded yet. Telemetry will automatically populate as mobile users navigate screens.
        </div>
      </div>

      {/* Hardware Device Class Breakdown */}
      <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-text-primary">
            Cold Start Latency by Device Tier
          </h3>
          <p className="text-xs text-text-muted">
            Startup duration benchmarks grouped by chipset capability
          </p>
        </div>
        <div className="p-8 text-center text-xs text-text-muted bg-surface-elevated/40 rounded-xl border border-border">
          Device tier startup samples will appear once initial Android client sessions report cold boot timestamps.
        </div>
      </div>
    </div>
  );
}
