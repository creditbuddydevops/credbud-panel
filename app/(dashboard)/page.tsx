"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Palette,
  LayoutTemplate,
  Tv,
  WalletCards,
  Gift,
  BookOpen,
  MessageSquareWarning,
  Users,
  Bug,
  ShieldCheck,
  ArrowUpRight,
  Power,
  AlertCircle,
  Clock,
  RefreshCw,
} from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { apiFetch } from "@/lib/apiFetch";
import { useOverviewStats } from "@/hooks/queries/useOverview";
import { formatCompactNumber, formatRelativeTime } from "@/lib/utils";
import { toast } from "sonner";

interface ControlOverview {
  projectId: string;
  totalUsers: number;
  maintenanceMode: boolean;
  minAppVersionCode: number;
  latestAppVersionName: string;
  activeFestivalCount: number;
  activeFestivalName: string | null;
  bannersTotal: number;
  bannersActive: number;
  adsTotal: number;
  adsActive: number;
  learnTotal: number;
  learnPublished: number;
  openComplaints: number;
  waitlistTotal: number;
  featureFlagsTotal: number;
  borrowProducts: Record<
    string,
    { comingSoon?: boolean; enabled?: boolean; displayName?: string }
  >;
  recentAudit: Array<{
    id: string;
    actorEmail: string;
    action: string;
    target: string;
    summary?: string;
    timestamp: string;
  }>;
}

const QUICK_MODULES = [
  {
    title: "UI & festivals",
    desc: "Switch festival themes, maintenance mode, and force-update gate.",
    href: "/control/events",
    icon: Palette,
    tone: "lime",
  },
  {
    title: "Banners & popups",
    desc: "Publish launch dialogs and screen-top cards with schedules.",
    href: "/control/banners",
    icon: LayoutTemplate,
    tone: "lavender",
  },
  {
    title: "Ads & sponsors",
    desc: "Manage Watch & Earn slots, coin rewards, and Home sponsor card.",
    href: "/control/ads",
    icon: Tv,
    tone: "neutral",
  },
  {
    title: "Borrow controls",
    desc: "Toggle Coming Soon to Live, set limits, APR, and review waitlist.",
    href: "/control/borrow",
    icon: WalletCards,
    tone: "neutral",
  },
  {
    title: "Earn & rewards",
    desc: "Tune spin wheel slices, coin flip caps, referrals, and campus tasks.",
    href: "/control/earn",
    icon: Gift,
    tone: "neutral",
  },
  {
    title: "Learn academy",
    desc: "Create lessons, edit quizzes, reorder modules, and publish live.",
    href: "/control/learn",
    icon: BookOpen,
    tone: "neutral",
  },
  {
    title: "Complaints inbox",
    desc: "Read in-app support tickets, reply directly, and resolve issues.",
    href: "/control/complaints",
    icon: MessageSquareWarning,
    tone: "neutral",
  },
  {
    title: "Users & limits",
    desc: "Inspect users, adjust limits or coins, freeze accounts, view logs.",
    href: "/users",
    icon: Users,
    tone: "neutral",
  },
];

export default function OverviewPage() {
  const queryClient = useQueryClient();
  const { data: stats, refetch: refetchStats } = useOverviewStats();
  const [mounted, setMounted] = useState(false);

  const controlQuery = useQuery<ControlOverview>({
    queryKey: ["control-overview"],
    queryFn: async () => {
      const res = await apiFetch<{ data: ControlOverview }>("/api/control/overview");
      return res.data;
    },
    staleTime: 60_000,
    gcTime: 1000 * 60 * 15,
  });

  const control = controlQuery.data ?? null;
  const loading = controlQuery.isFetching;
  const error =
    controlQuery.error instanceof Error ? controlQuery.error.message : "";

  const loadControl = async (fresh = false) => {
    if (fresh) {
      try {
        const [ctrlRes] = await Promise.all([
          apiFetch<{ data: ControlOverview }>("/api/control/overview?fresh=1"),
          queryClient.invalidateQueries({ queryKey: ["system-alerts"] }),
          refetchStats(),
        ]);
        queryClient.setQueryData(["control-overview"], ctrlRes.data);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to refresh overview");
      }
      return;
    }
    await controlQuery.refetch();
  };

  useEffect(() => {
    setMounted(true);
    const handler = () => {
      loadControl(true);
    };
    window.addEventListener("creditbuddy:refresh", handler);
    return () => window.removeEventListener("creditbuddy:refresh", handler);
  }, []);

  const toggleMaintenance = async () => {
    if (!control) return;
    const next = !control.maintenanceMode;
    try {
      const currentRes = await apiFetch<{ data: Record<string, unknown> }>(
        "/api/control/config?scope=app"
      );
      await apiFetch("/api/control/config?scope=app", {
        method: "PUT",
        body: JSON.stringify({ ...currentRes.data, maintenanceMode: next }),
      });
      queryClient.setQueryData<ControlOverview>(["control-overview"], (prev) =>
        prev ? { ...prev, maintenanceMode: next } : prev
      );
      await queryClient.invalidateQueries({ queryKey: ["system-alerts"] });
      toast.success(next ? "Maintenance mode enabled on Android app" : "App returned to normal live mode");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to toggle maintenance");
    }
  };

  const productList = [
    { key: "one_day", fallbackName: "One Day Cash" },
    { key: "personal", fallbackName: "Personal Cash" },
    { key: "emergency", fallbackName: "Emergency Medical" },
  ];

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-bold tracking-[-0.03em] text-text-primary">
            Control room{" "}
            <span className="font-serif italic font-normal text-brand-lavender">
              for every screen
            </span>
          </h1>
          <p className="text-sm text-text-muted max-w-[68ch]">
            Live remote configuration and telemetry synced directly with{" "}
            <code className="font-mono text-xs text-text-primary">
              {control?.projectId || "creditbuddy-main"}
            </code>
            .
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => loadControl(true)}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl border border-border bg-surface hover:bg-surface-elevated transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            onClick={toggleMaintenance}
            disabled={!control}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-all active:scale-[0.97] disabled:opacity-50 ${
              control?.maintenanceMode
                ? "bg-danger text-white"
                : "bg-primary text-primary-foreground"
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            {control?.maintenanceMode ? "Exit maintenance" : "Maintenance mode"}
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl border border-danger/40 bg-danger/10 text-danger text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      {/* Primary KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-border bg-surface p-6 space-y-3">
          <div className="flex items-center justify-between text-xs text-text-muted">
            <span>Registered users</span>
            <Users className="w-4 h-4 text-text-muted" />
          </div>
          <div className="font-display text-3xl font-bold tracking-tight">
            {formatCompactNumber(control?.totalUsers ?? stats?.totalUsers ?? 0)}
          </div>
          <p className="text-xs font-mono text-text-muted">
            Min build v{control?.latestAppVersionName || "1.2"} (code {control?.minAppVersionCode ?? 1})
          </p>
        </div>

        <div className="rounded-xl bg-brand-lime text-brand-carbon p-6 space-y-3">
          <div className="flex items-center justify-between text-xs font-medium opacity-80">
            <span>Active festival</span>
            <Palette className="w-4 h-4" />
          </div>
          <div className="font-display text-2xl font-bold tracking-tight truncate">
            {control?.activeFestivalName || "Default theme"}
          </div>
          <p className="text-xs opacity-80">
            {control?.activeFestivalCount
              ? `${control.activeFestivalCount} scheduled event(s) enabled`
              : "Using base Acid Lime & Lavender"}
          </p>
        </div>

        <div className="rounded-xl bg-brand-lavender text-brand-carbon p-6 space-y-3">
          <div className="flex items-center justify-between text-xs font-medium opacity-80">
            <span>Open complaints</span>
            <MessageSquareWarning className="w-4 h-4" />
          </div>
          <div className="font-display text-3xl font-bold tracking-tight">
            {control?.openComplaints ?? 0}
          </div>
          <Link
            href="/control/complaints"
            className="inline-flex items-center gap-1 text-xs font-semibold underline underline-offset-4"
          >
            Open inbox <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="rounded-xl border border-border bg-surface p-6 space-y-3">
          <div className="flex items-center justify-between text-xs text-text-muted">
            <span>Crash-free rate</span>
            <Bug className="w-4 h-4 text-text-muted" />
          </div>
          <div className="font-display text-3xl font-bold tracking-tight">
            {stats?.crashFreeUsers ?? 100}%
          </div>
          <p className="text-xs font-mono text-text-muted">
            {stats?.totalErrors ?? 0} error events in window
          </p>
        </div>
      </div>

      {/* Live remote content inventory + Borrow status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-xl border border-border bg-surface p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold">Remote content state</h2>
              <p className="text-xs text-text-muted">Everything currently synced to Android clients</p>
            </div>
            <span className="font-mono text-[11px] px-2.5 py-1 rounded-lg border border-border bg-surface-elevated text-text-muted">
              Realtime Firestore
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl bg-surface-elevated border border-border">
              <p className="text-xs text-text-muted">Banners</p>
              <p className="font-display text-2xl font-bold mt-1">{control?.bannersActive ?? 0}</p>
              <p className="text-[11px] text-text-muted font-mono">of {control?.bannersTotal ?? 0}</p>
            </div>
            <div className="p-4 rounded-xl bg-surface-elevated border border-border">
              <p className="text-xs text-text-muted">Ad slots</p>
              <p className="font-display text-2xl font-bold mt-1">{control?.adsActive ?? 0}</p>
              <p className="text-[11px] text-text-muted font-mono">of {control?.adsTotal ?? 0}</p>
            </div>
            <div className="p-4 rounded-xl bg-surface-elevated border border-border">
              <p className="text-xs text-text-muted">Lessons</p>
              <p className="font-display text-2xl font-bold mt-1">{control?.learnPublished ?? 0}</p>
              <p className="text-[11px] text-text-muted font-mono">of {control?.learnTotal ?? 0}</p>
            </div>
            <div className="p-4 rounded-xl bg-surface-elevated border border-border">
              <p className="text-xs text-text-muted">Waitlist</p>
              <p className="font-display text-2xl font-bold mt-1">{control?.waitlistTotal ?? 0}</p>
              <p className="text-[11px] text-text-muted font-mono">{control?.featureFlagsTotal ?? 0} flags</p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-border bg-surface p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold">Credit lines</h2>
              <p className="text-xs text-text-muted">Instant Coming Soon to Live switches</p>
            </div>
            <Link
              href="/control/borrow"
              className="text-xs font-semibold text-accent hover:underline"
            >
              Manage
            </Link>
          </div>

          <div className="space-y-2">
            {productList.map(({ key, fallbackName }) => {
              const p = control?.borrowProducts?.[key];
              const isLive = p && p.enabled !== false && p.comingSoon === false;
              const isEmergency = key === "emergency";
              return (
                <div
                  key={key}
                  className="flex items-center justify-between p-3 rounded-xl bg-surface-elevated border border-border"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                        isEmergency ? "bg-danger" : key === "one_day" ? "bg-brand-lime" : "bg-brand-lavender"
                      }`}
                    />
                    <span className="text-sm font-medium truncate">
                      {p?.displayName || fallbackName}
                    </span>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border ${
                      isLive
                        ? "bg-success/15 text-success border-success/30"
                        : "bg-warning/15 text-warning border-warning/30"
                    }`}
                  >
                    {isLive ? "Live" : "Coming soon"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Control modules grid */}
      <div className="space-y-3">
        <h2 className="font-display text-lg font-bold">Manage the app</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {QUICK_MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.href}
                href={mod.href}
                className="group rounded-xl border border-border bg-surface hover:bg-surface-elevated p-5 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`h-9 w-9 rounded-lg flex items-center justify-center ${
                      mod.tone === "lime"
                        ? "bg-brand-lime text-brand-carbon"
                        : mod.tone === "lavender"
                        ? "bg-brand-lavender text-brand-carbon"
                        : "bg-surface-elevated border border-border text-text-primary"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-text-muted group-hover:text-text-primary transition-colors" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-text-primary">
                    {mod.title}
                  </h3>
                  <p className="text-xs text-text-muted mt-1 leading-relaxed">
                    {mod.desc}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Telemetry charts + Audit feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 rounded-xl border border-border bg-surface p-6 space-y-4">
          <div>
            <h3 className="font-display text-base font-bold">Error volume</h3>
            <p className="text-xs text-text-muted">Severity counts over selected window</p>
          </div>
          <div className="h-52 w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats?.errorsOverTime || []}>
                  <XAxis dataKey="time" stroke="#737370" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="#737370" fontSize={11} tickLine={false} axisLine={false} width={28} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#1C1C1C",
                      borderColor: "#2E2E2E",
                      borderRadius: "8px",
                      color: "#F5F5F3",
                      fontSize: "12px",
                    }}
                  />
                  <Area type="monotone" dataKey="ERROR" stroke="#FF4D4F" fill="#FF4D4F" fillOpacity={0.15} strokeWidth={2} />
                  <Area type="monotone" dataKey="WARN" stroke="#F5B82E" fill="#F5B82E" fillOpacity={0.12} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full rounded-lg bg-surface-elevated" />
            )}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl border border-border bg-surface p-6 space-y-4">
          <div>
            <h3 className="font-display text-base font-bold">API traffic</h3>
            <p className="text-xs text-text-muted">Requests logged from Android clients</p>
          </div>
          <div className="h-52 w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats?.apiRequestsOverTime || []}>
                  <XAxis dataKey="time" stroke="#737370" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="#737370" fontSize={11} tickLine={false} axisLine={false} width={32} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#1C1C1C",
                      borderColor: "#2E2E2E",
                      borderRadius: "8px",
                      color: "#F5F5F3",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="requests" fill="#D8FF54" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full rounded-lg bg-surface-elevated" />
            )}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl border border-border bg-surface p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold">Recent admin actions</h3>
              <p className="text-xs text-text-muted">Immutable audit trail</p>
            </div>
            <Link href="/audit" className="text-xs font-semibold text-accent hover:underline">
              All logs
            </Link>
          </div>
          <div className="space-y-2.5">
            {!control?.recentAudit?.length ? (
              <div className="p-4 rounded-xl bg-surface-elevated border border-border text-xs text-text-muted flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                No mutations logged yet.
              </div>
            ) : (
              control.recentAudit.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-lg bg-surface-elevated border border-border space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-text-primary truncate">
                      {item.action}
                    </span>
                    <span className="text-[10px] text-text-muted inline-flex items-center gap-1 shrink-0">
                      <Clock className="w-3 h-3" />
                      {formatRelativeTime(item.timestamp)}
                    </span>
                  </div>
                  <p className="text-xs text-text-muted truncate">
                    {item.summary || item.target}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
