"use client";

import React, { useState, useEffect } from "react";
import {
  Radio,
  Play,
  Pause,
  Filter,
  Trash2,
  MapPin,
  Clock,
  ArrowUpRight,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
} from "recharts";
import { SeverityBadge, HttpStatusChip, MethodBadge } from "@/components/ui/Badges";
import { useRealtime } from "@/hooks/queries/useRealtime";
import { formatRelativeTime } from "@/lib/utils";
import { Severity } from "@/types";

export default function RealtimePage() {
  const { data: realtimeData, isLoading } = useRealtime();
  const [isPaused, setIsPaused] = useState(false);
  const [levelFilter, setLevelFilter] = useState<string>("ALL");
  const [clearedBefore, setClearedBefore] = useState<number>(0);

  const activeUsers = realtimeData?.activeUsers ?? 0;
  const screenDistribution = realtimeData?.screens || [];
  const rawLogs = realtimeData?.recentLogs || [];

  const [history, setHistory] = useState<Array<{ minute: string; users: number }>>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const timeStr = new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    setHistory((prev) => {
      const next = [...prev, { minute: timeStr, users: activeUsers }];
      return next.slice(-10);
    });
  }, [activeUsers]);

  const activeTrend = history.length > 0 ? history : [
    { minute: "Now", users: activeUsers },
  ];

  const filteredLogs = rawLogs.filter((log: any) => {
    if (clearedBefore && new Date(log.timestamp || log.time || 0).getTime() <= clearedBefore) return false;
    if (levelFilter !== "ALL" && log.level !== levelFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-text-primary">
              Real-time Telemetry
            </h1>
            <span className="flex h-2.5 w-2.5 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-success"></span>
            </span>
          </div>
          <p className="text-xs text-text-muted mt-1">
            Sub-second live streaming feed connected to mobile app sessions
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsPaused(!isPaused)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-border bg-surface hover:bg-surface-elevated text-text-primary transition-colors"
          >
            {isPaused ? (
              <>
                <Play className="w-3.5 h-3.5 text-success" />
                <span>Resume Stream</span>
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5 text-warning" />
                <span>Pause Stream</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Row 1: Active Users Live & Active Screen Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Active Now Chart Card */}
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm lg:col-span-2 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-success/15 flex items-center justify-center text-success relative">
                <Radio className="w-6 h-6" />
                <span className="absolute -top-1 -right-1 flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-success"></span>
                </span>
              </div>
              <div>
                <span className="text-xs font-medium text-text-muted">
                  Active Users in Foreground
                </span>
                <div className="text-3xl font-bold tracking-tight text-text-primary font-mono">
                  {activeUsers}
                </div>
              </div>
            </div>
            <div className="text-xs text-text-muted text-right">
              <span>Sampling: 100%</span>
              <span className="block text-[11px] text-success">Live Socket</span>
            </div>
          </div>

          <div className="h-40 w-full mt-4">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={activeTrend}>
                  <XAxis dataKey="minute" stroke="#64748B" fontSize={11} tickLine={false} />
                  <YAxis
                    domain={[0, Math.max(5, activeUsers + 2)]}
                    stroke="#64748B"
                    fontSize={11}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111827",
                      borderColor: "#1F2937",
                      borderRadius: "12px",
                      color: "#E5E7EB",
                      fontSize: "12px",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="users"
                    stroke="#10B981"
                    strokeWidth={2}
                    dot={{ r: 3, fill: "#10B981" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full bg-surface-elevated/40 rounded-xl" />
            )}
          </div>
        </div>

        {/* Currently Open Screens */}
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-text-primary mb-1">
              Active Screen Distribution
            </h3>
            <p className="text-xs text-text-muted mb-3">
              Where users are interacting right now
            </p>
            {screenDistribution.length === 0 ? (
              <div className="p-8 text-center text-xs text-text-muted bg-surface-elevated/40 rounded-xl border border-border">
                No active screen sessions reporting right now
              </div>
            ) : (
              <div className="space-y-2.5">
                {screenDistribution.map((item: any) => (
                  <div key={item.screen} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono text-text-primary truncate">{item.screen}</span>
                      <span className="font-semibold text-text-muted">{item.count}</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-surface-elevated overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full"
                        style={{ width: `${Math.min(100, (item.count / Math.max(1, activeUsers)) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Live Log Stream Terminal */}
      <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-text-primary">
              Live Log Terminal Stream
            </h3>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-surface-elevated text-text-muted border border-border">
              {filteredLogs.length} events buffered
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Filter buttons */}
            {(["ALL", "FATAL", "ERROR", "WARN", "INFO"] as const).map((lvl) => (
              <button
                key={lvl}
                onClick={() => setLevelFilter(lvl)}
                className={`px-2 py-1 rounded text-xs font-mono font-medium transition-colors ${
                  levelFilter === lvl
                    ? "bg-primary text-white"
                    : "bg-surface-elevated text-text-muted hover:text-text-primary"
                }`}
              >
                {lvl}
              </button>
            ))}
            <button
              onClick={() => setClearedBefore(Date.now())}
              title="Clear terminal buffer"
              className="p-1.5 rounded text-text-muted hover:text-danger hover:bg-surface-elevated transition-colors ml-2"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Terminal viewport */}
        <div className="h-80 overflow-y-auto rounded-xl bg-[#090D16] border border-border/80 p-3 font-mono text-xs space-y-1.5">
          {filteredLogs.length === 0 ? (
            <div className="text-center py-12 text-text-muted">
              No logs matching filter in stream buffer.
            </div>
          ) : (
            filteredLogs.map((log: any) => (
              <div
                key={log.id}
                className="flex items-start gap-3 hover:bg-white/5 py-1 px-2 rounded transition-colors"
              >
                <span className="text-text-muted select-none shrink-0">{log.time}</span>
                <SeverityBadge severity={log.level} />
                <span className="text-text-muted shrink-0">[{log.tag}]</span>
                <span className="text-text-primary break-all">{log.message}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
