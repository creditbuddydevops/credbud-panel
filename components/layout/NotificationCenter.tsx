"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bell,
  ShieldAlert,
  AlertTriangle,
  Info,
  CheckCheck,
  RefreshCw,
  X,
  ArrowUpRight,
  RotateCcw,
} from "lucide-react";
import { useSystemAlerts } from "@/hooks/queries/useSystemAlerts";
import { formatRelativeTime } from "@/lib/utils";
import type { AlertSeverity } from "@/app/api/notifications/feed/route";

type FilterMode = "all" | "critical" | "warning";

const SEVERITY_META: Record<
  AlertSeverity,
  {
    icon: React.ElementType;
    toneClass: string;
    label: string;
  }
> = {
  critical: {
    icon: ShieldAlert,
    toneClass: "text-danger bg-danger/10 border-danger/30",
    label: "Critical",
  },
  warning: {
    icon: AlertTriangle,
    toneClass: "text-warning bg-warning/10 border-warning/30",
    label: "Warning",
  },
  info: {
    icon: Info,
    toneClass: "text-info bg-info/10 border-info/30",
    label: "Info",
  },
};

export function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<FilterMode>("all");
  const containerRef = useRef<HTMLDivElement>(null);

  const {
    activeAlerts,
    dismissedCount,
    unreadCount,
    unreadCriticalCount,
    isFetching,
    checkedAt,
    dismiss,
    markAllRead,
    restoreAll,
    refreshNow,
  } = useSystemAlerts();

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  useEffect(() => {
    const onGlobalRefresh = () => {
      refreshNow();
    };
    window.addEventListener("creditbuddy:refresh", onGlobalRefresh);
    return () => window.removeEventListener("creditbuddy:refresh", onGlobalRefresh);
  }, [refreshNow]);

  const filteredAlerts = useMemo(() => {
    if (filter === "all") return activeAlerts;
    return activeAlerts.filter((a) => a.severity === filter);
  }, [activeAlerts, filter]);

  const badgeTone =
    unreadCriticalCount > 0
      ? "bg-danger text-white"
      : "bg-warning text-brand-carbon";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifications (${unreadCount} active)`}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative p-2 rounded-lg border border-border text-text-muted hover:text-text-primary bg-surface-elevated transition-colors inline-flex items-center justify-center active:scale-[0.97]"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span
            className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-mono font-bold flex items-center justify-center ${badgeTone}`}
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="System notifications"
          className="absolute right-0 mt-2 w-[360px] max-w-[calc(100vw-24px)] rounded-xl border border-border bg-surface z-50 overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-border">
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold text-text-primary leading-none">
                Notifications
              </h3>
              <p className="text-[11px] font-mono text-text-muted mt-1">
                {unreadCount === 0
                  ? "No active warnings"
                  : `${unreadCount} active${unreadCriticalCount > 0 ? `, ${unreadCriticalCount} critical` : ""}`}
                {checkedAt ? ` · ${formatRelativeTime(checkedAt)}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={refreshNow}
                title="Check now"
                aria-label="Refresh notifications"
                className="p-1.5 rounded-lg border border-border bg-surface-elevated text-text-muted hover:text-text-primary transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin text-primary" : ""}`} />
              </button>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  title="Dismiss all current warnings"
                  aria-label="Mark all read"
                  className="p-1.5 rounded-lg border border-border bg-surface-elevated text-text-muted hover:text-text-primary transition-colors"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Filter tabs */}
          <div className="flex items-center gap-1 px-4 py-2 border-b border-border bg-surface-elevated">
            {(
              [
                ["all", `All (${activeAlerts.length})`],
                ["critical", `Critical (${activeAlerts.filter((a) => a.severity === "critical").length})`],
                ["warning", `Warnings (${activeAlerts.filter((a) => a.severity === "warning").length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                  filter === id
                    ? "bg-primary text-primary-foreground"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Alert list */}
          <div className="max-h-[380px] overflow-y-auto divide-y divide-border">
            {filteredAlerts.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-sm font-medium text-text-primary">All systems clear</p>
                <p className="text-xs text-text-muted">
                  {filter === "all"
                    ? "No active crashes, incidents, or urgent warnings right now."
                    : `No ${filter} warnings right now.`}
                </p>
              </div>
            ) : (
              filteredAlerts.map((alert) => {
                const meta = SEVERITY_META[alert.severity];
                const Icon = meta.icon;
                return (
                  <div
                    key={alert.id}
                    className="p-4 hover:bg-surface-elevated transition-colors space-y-2"
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${meta.toneClass}`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-text-primary leading-snug">
                            {alert.title}
                          </p>
                          <button
                            type="button"
                            onClick={() => dismiss(alert)}
                            aria-label={`Dismiss ${alert.title}`}
                            className="p-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-xs text-text-muted leading-relaxed">
                          {alert.detail}
                        </p>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[11px] font-mono text-text-muted">
                            {meta.label} · {formatRelativeTime(alert.timestamp)}
                          </span>
                          <Link
                            href={alert.href}
                            onClick={() => setOpen(false)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                          >
                            Open
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-surface-elevated text-xs">
            <Link
              href="/alerts"
              onClick={() => setOpen(false)}
              className="font-medium text-text-primary hover:underline"
            >
              Manage alert rules
            </Link>
            {dismissedCount > 0 && (
              <button
                type="button"
                onClick={restoreAll}
                className="inline-flex items-center gap-1 text-text-muted hover:text-text-primary transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore {dismissedCount}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
