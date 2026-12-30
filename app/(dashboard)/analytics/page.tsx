"use client";

import React, { useState } from "react";
import {
  BarChart3,
  TrendingUp,
  Activity,
  Users,
  Calendar,
  Layers,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { useAnalytics } from "@/hooks/queries/useAnalytics";
import { formatCompactNumber, formatRelativeTime } from "@/lib/utils";

export default function AnalyticsPage() {
  const { data: analyticsData, isLoading } = useAnalytics();
  const [mounted, setMounted] = useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const growthData = analyticsData?.growthData || [];
  const topEvents = analyticsData?.topEvents || [];
  const dau = analyticsData?.dau ?? 0;
  const mau = analyticsData?.mau ?? 0;
  const stickiness = analyticsData?.stickiness ?? 0;
  const totalEvents = analyticsData?.totalEvents ?? 0;

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-text-primary">
          Product & Event Analytics
        </h1>
        <p className="text-xs text-text-muted mt-1">
          Engagement metrics, DAU/MAU cohorts, and custom event telemetry
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">DAU (24h)</span>
          <div className="text-2xl font-bold font-mono text-text-primary mt-1">
            {formatCompactNumber(dau)}
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">Active users today</span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">MAU (30d)</span>
          <div className="text-2xl font-bold font-mono text-text-primary mt-1">
            {formatCompactNumber(mau)}
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">Monthly actives</span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">DAU / MAU Stickiness</span>
          <div className="text-2xl font-bold font-mono text-emerald-400 mt-1">
            {stickiness}%
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">
            {stickiness > 20 ? "Healthy retention" : "Awaiting user sessions"}
          </span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Tracked Events (Period)</span>
          <div className="text-2xl font-bold font-mono text-primary mt-1">
            {formatCompactNumber(totalEvents)}
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">
            Across {topEvents.length} event types
          </span>
        </div>
      </div>

      {/* User Growth Chart */}
      <div className="p-5 rounded-2xl border border-border bg-surface shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-text-primary">
              Active User Trajectory
            </h3>
            <p className="text-xs text-text-muted">Active participant distribution over recent days</p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1.5 text-accent">
              <span className="w-2 h-2 rounded-full bg-accent" /> Daily Actives
            </span>
          </div>
        </div>

        <div className="h-64 w-full">
          {growthData.length === 0 ? (
            <div className="h-full w-full flex items-center justify-center text-xs text-text-muted bg-surface-elevated/40 rounded-xl border border-border">
              No historical trajectory events logged yet
            </div>
          ) : mounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={growthData}>
                <XAxis dataKey="month" stroke="#64748B" fontSize={11} tickLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} tickFormatter={(v) => `${v}`} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#111827",
                    borderColor: "#1F2937",
                    borderRadius: "12px",
                    color: "#E5E7EB",
                    fontSize: "12px",
                  }}
                />
                <Area type="monotone" dataKey="dau" stroke="#22D3EE" fill="#22D3EE" fillOpacity={0.15} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full w-full bg-surface-elevated/40 rounded-xl" />
          )}
        </div>
      </div>

      {/* Custom Event Catalog */}
      <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
        <div className="p-4 border-b border-border">
          <h3 className="text-sm font-semibold text-text-primary">
            Tracked Event Catalog
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-elevated/40 text-text-muted font-medium">
                <th className="py-3 px-4">Event Name</th>
                <th className="py-3 px-4 text-right">Total Fires</th>
                <th className="py-3 px-4 text-right">Unique Users</th>
                <th className="py-3 px-4">Last Dispatched</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {topEvents.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-xs text-text-muted">
                    No custom analytics events dispatched yet.
                  </td>
                </tr>
              ) : (
                topEvents.map((evt: any) => (
                  <tr key={evt.name} className="hover:bg-surface-elevated/50 transition-colors">
                    <td className="py-3 px-4 font-mono font-medium text-text-primary">
                      {evt.name}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-text-muted">
                      {formatCompactNumber(evt.count)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-text-muted">
                      {formatCompactNumber(evt.users || 0)}
                    </td>
                    <td className="py-3 px-4 text-text-muted font-mono">
                      {evt.lastSeen ? formatRelativeTime(evt.lastSeen) : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
