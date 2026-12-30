"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  MonitorSmartphone,
  Clock,
  Layers,
  Zap,
  AlertOctagon,
  ChevronRight,
  ArrowRight,
  Activity,
  User,
} from "lucide-react";
import { useSessions } from "@/hooks/queries/useSessions";
import { useQuery } from "@tanstack/react-query";
import { formatRelativeTime } from "@/lib/utils";

export default function SessionsPage() {
  const { data: rawSessions, isLoading } = useSessions();
  const sessions = Array.isArray(rawSessions) ? rawSessions : [];
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Auto-select first session when data arrives
  const activeSessionId = selectedId || (sessions.length > 0 ? sessions[0].id : null);

  const { data: sessionDetailRes } = useQuery({
    queryKey: ["session-detail", activeSessionId],
    queryFn: async () => {
      if (!activeSessionId) return null;
      const res = await fetch(`/api/sessions?sessionId=${activeSessionId}`);
      if (!res.ok) return null;
      return res.json();
    },
    enabled: Boolean(activeSessionId),
  });

  const selectedSession = sessions.find((s: any) => s.id === activeSessionId) || sessions[0];
  const timeline = sessionDetailRes?.data?.timeline || [];

  // Aggregated live KPIs from real sessions
  const totalCount = sessions.length;
  const totalDuration = sessions.reduce((acc: number, s: any) => acc + (s.durationSeconds || 0), 0);
  const avgDuration = totalCount > 0 ? Math.round(totalDuration / totalCount) : 0;
  const crashedCount = sessions.filter((s: any) => s.crashed).length;
  const crashRate = totalCount > 0 ? Math.round((crashedCount / totalCount) * 1000) / 10 : 0;

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-text-primary">
          User Sessions & Journey Replay
        </h1>
        <p className="text-xs text-text-muted mt-1">
          Detailed trace of individual mobile user visits, screen transitions, and crash terminations
        </p>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Total Recorded</span>
          <div className="text-2xl font-bold font-mono text-text-primary mt-1">
            {totalCount}
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">Live Firestore sessions</span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Avg Session Length</span>
          <div className="text-2xl font-bold font-mono text-text-primary mt-1">
            {Math.floor(avgDuration / 60)}m {avgDuration % 60}s
          </div>
          <span className="text-[11px] text-success mt-1 block">Telemetry average</span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Crashed Sessions</span>
          <div className={`text-2xl font-bold font-mono mt-1 ${crashedCount > 0 ? "text-danger" : "text-success"}`}>
            {crashedCount}
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">{crashRate}% Crash rate</span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Crash-Free Rate</span>
          <div className="text-2xl font-bold font-mono text-success mt-1">
            {totalCount > 0 ? `${(100 - crashRate).toFixed(1)}%` : "100%"}
          </div>
          <span className="text-[11px] text-success mt-1 block">Stability index</span>
        </div>
      </div>

      {/* Main Split: Sessions List + Vertical Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Sessions Table (2 cols) */}
        <div className="lg:col-span-2 rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
          <div className="p-4 border-b border-border">
            <h3 className="text-sm font-semibold text-text-primary">
              Recent Recorded Sessions
            </h3>
          </div>

          {isLoading ? (
            <div className="p-12 text-center text-xs text-text-muted">
              Loading session records from Firestore...
            </div>
          ) : sessions.length === 0 ? (
            <div className="p-12 text-center text-xs text-text-muted">
              No mobile user sessions recorded yet. Android app telemetry will populate here once active.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-elevated/40 text-text-muted font-medium">
                    <th className="py-3 px-4">Session & User</th>
                    <th className="py-3 px-4">Duration</th>
                    <th className="py-3 px-4 text-right">Screens</th>
                    <th className="py-3 px-4 text-right">Events</th>
                    <th className="py-3 px-4">Device</th>
                    <th className="py-3 px-4">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {sessions.map((s: any) => (
                    <tr
                      key={s.id}
                      onClick={() => setSelectedId(s.id)}
                      className={`cursor-pointer transition-colors ${
                        activeSessionId === s.id
                          ? "bg-primary/10 border-l-2 border-l-primary"
                          : "hover:bg-surface-elevated/50"
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-text-primary">{s.userName || s.userId || "Anonymous"}</div>
                        <div className="font-mono text-[11px] text-text-muted">{s.id}</div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-text-muted">
                        {Math.floor((s.durationSeconds || 0) / 60)}m {(s.durationSeconds || 0) % 60}s
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-text-muted">
                        {s.screensCount ?? 0}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-text-muted">
                        {s.eventCount ?? 0}
                      </td>
                      <td className="py-3.5 px-4 text-text-muted">{s.device || s.deviceModel || "Unknown"}</td>
                      <td className="py-3.5 px-4">
                        {s.crashed ? (
                          <span className="inline-flex items-center gap-1 text-danger font-medium text-[11px] bg-danger/10 px-2 py-0.5 rounded border border-danger/20">
                            <AlertOctagon className="w-3 h-3" /> Crashed
                          </span>
                        ) : (
                          <span className="text-success text-[11px] bg-success/10 px-2 py-0.5 rounded border border-success/20">
                            Completed
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Selected Session Vertical Event Trail (1 col) */}
        <div className="p-5 rounded-2xl border border-border bg-surface shadow-sm space-y-4">
          <div className="border-b border-border pb-3">
            <h3 className="text-sm font-semibold text-text-primary">
              Session Event Timeline
            </h3>
            {selectedSession ? (
              <span className="font-mono text-xs text-text-muted block mt-0.5">
                {selectedSession.id} &bull; {selectedSession.device || selectedSession.deviceModel || "Device"}
              </span>
            ) : (
              <span className="text-xs text-text-muted block mt-0.5">Select a session to inspect</span>
            )}
          </div>

          {timeline.length === 0 ? (
            <div className="py-12 text-center text-xs text-text-muted">
              {selectedSession ? "No detailed events or log breadcrumbs logged for this session." : "No session selected."}
            </div>
          ) : (
            <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-border">
              {timeline.map((item: any, idx: number) => {
                const isError = item.level === "ERROR" || item.level === "FATAL" || item.type === "crash";
                return (
                  <div key={item.id || idx} className="relative text-xs">
                    <span
                      className={`absolute -left-6 top-1 w-2.5 h-2.5 rounded-full ring-4 ring-surface ${
                        isError ? "bg-danger" : "bg-primary"
                      }`}
                    />
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] text-text-muted">
                        {item.timestamp ? formatRelativeTime(item.timestamp) : "T"}
                      </span>
                      <span className="font-mono text-[9px] uppercase font-bold text-text-muted">
                        {item.type || item.level || "EVENT"}
                      </span>
                    </div>
                    <p className={`font-mono text-xs mt-0.5 ${isError ? "text-danger" : "text-text-primary"}`}>
                      {item.message || item.eventName || item.screenName || "Action"}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
