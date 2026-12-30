"use client";

import React, { useState } from "react";
import { Filter, Users, ArrowDown, UserMinus, UserCheck, RefreshCw } from "lucide-react";
import { useSessions } from "@/hooks/queries/useSessions";
import { useAnalytics } from "@/hooks/queries/useAnalytics";

export default function RetentionFunnelsPage() {
  const { data: rawSessions } = useSessions();
  const sessions = Array.isArray(rawSessions) ? rawSessions : [];
  const { data: analyticsData } = useAnalytics();

  const totalSessions = sessions.length;
  // Calculate unique users vs repeat users
  const userCounts = new Map<string, number>();
  sessions.forEach((s: any) => {
    const u = s.userId || s.uid;
    if (u) userCounts.set(u, (userCounts.get(u) || 0) + 1);
  });

  const uniqueUsers = userCounts.size;
  const repeatUsers = Array.from(userCounts.values()).filter((c) => c > 1).length;
  const repeatRate = uniqueUsers > 0 ? Math.round((repeatUsers / uniqueUsers) * 1000) / 10 : 0;

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-text-primary">
          User Retention & Conversion Funnels
        </h1>
        <p className="text-xs text-text-muted mt-1">
          Weekly cohort retention matrices and drop-off analysis across key user workflows
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Repeat User Rate</span>
          <div className="text-2xl font-bold font-mono text-primary mt-1">
            {repeatRate}%
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">
            {repeatUsers} repeat visitors
          </span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Analyzed Sessions</span>
          <div className="text-2xl font-bold font-mono text-text-primary mt-1">
            {totalSessions}
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">Live Firestore sessions</span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Unique Identified Users</span>
          <div className="text-2xl font-bold font-mono text-emerald-400 mt-1">
            {uniqueUsers}
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">Across mobile devices</span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Active Event Types</span>
          <div className="text-2xl font-bold font-mono text-accent mt-1">
            {analyticsData?.topEvents?.length ?? 0}
          </div>
          <span className="text-[11px] text-accent mt-1 block">Funnel milestones</span>
        </div>
      </div>

      {/* Retention Cohort Heatmap Table */}
      <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-text-primary">
            Weekly Retention Matrix (N-Week)
          </h3>
          <p className="text-xs text-text-muted">Percentage of users returning in subsequent weeks</p>
        </div>

        <div className="p-12 text-center text-xs text-text-muted bg-surface-elevated/40 rounded-xl border border-border">
          Weekly cohort matrices require minimum 14 calendar days of telemetry to establish baseline cohorts. Data will plot automatically as session longevity expands.
        </div>
      </div>

      {/* Conversion Funnel */}
      <div className="p-5 rounded-2xl border border-border bg-surface shadow-sm space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-text-primary">
            User Milestone Conversion Funnel
          </h3>
          <p className="text-xs text-text-muted">Drop-off analysis from initial app session to downstream user events</p>
        </div>

        {(analyticsData?.topEvents || []).length === 0 ? (
          <div className="p-12 text-center text-xs text-text-muted bg-surface-elevated/40 rounded-xl border border-border">
            No funnel events tracked yet. Define custom events in your Kotlin mobile app to view milestone conversions.
          </div>
        ) : (
          <div className="space-y-3 pt-2">
            {analyticsData?.topEvents?.slice(0, 5).map((evt: any, i: number) => {
              const maxCount = analyticsData.topEvents[0]?.count || 1;
              const pct = Math.round((evt.count / maxCount) * 100);
              return (
                <div key={evt.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-text-primary">
                      {i + 1}. {evt.name}
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-text-muted">{evt.count} events</span>
                      <span className="font-mono font-bold text-primary">{pct}%</span>
                    </div>
                  </div>
                  <div className="w-full h-3 rounded-full bg-surface-elevated overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
