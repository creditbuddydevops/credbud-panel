"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Search,
  RefreshCw,
  Sun,
  Moon,
  Bell,
  ShieldCheck,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useUiStore, DateRangeOption } from "@/store/useUiStore";
import { cn } from "@/lib/utils";

const ROUTE_TITLES: Record<string, string> = {
  "/": "Overview",
  "/control/events": "UI & Festivals",
  "/control/banners": "Banners & Popups",
  "/control/ads": "Ads & Sponsors",
  "/control/borrow": "Borrow Controls",
  "/control/earn": "Earn & Rewards",
  "/control/learn": "Learn Academy",
  "/control/complaints": "Complaints",
  "/flags": "Feature Flags",
  "/announcements": "Announcements",
};

export function Topbar() {
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const {
    dateRange,
    setDateRange,
    autoRefreshInterval,
    setAutoRefreshInterval,
    setCommandPaletteOpen,
  } = useUiStore();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const title =
    ROUTE_TITLES[pathname] ||
    pathname
      .split("/")
      .filter(Boolean)
      .pop()
      ?.replace(/-/g, " ") ||
    "Overview";

  const handleManualRefresh = () => {
    setIsRefreshing(true);
    window.dispatchEvent(new Event("creditbuddy:refresh"));
    setTimeout(() => setIsRefreshing(false), 500);
  };

  return (
    <header className="h-16 border-b border-border bg-surface px-6 flex items-center justify-between gap-4 sticky top-0 z-20 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-xs text-text-muted hidden sm:inline">Control</span>
        <span className="text-xs text-text-muted hidden sm:inline">/</span>
        <span className="font-display text-sm font-bold text-text-primary capitalize truncate">
          {title}
        </span>

        <span className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border bg-surface-elevated text-[11px] font-mono text-text-muted">
          <ShieldCheck className="w-3.5 h-3.5 text-success" />
          Single Firebase: creditbuddy-main
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={() => setCommandPaletteOpen(true)}
          className="hidden md:flex items-center gap-2 px-3 py-1.5 text-xs text-text-muted bg-surface-elevated hover:text-text-primary border border-border rounded-lg transition-colors w-52 justify-between"
        >
          <span className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5" />
            <span>Jump to page...</span>
          </span>
          <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-surface border border-border rounded text-text-muted">
            Ctrl K
          </kbd>
        </button>

        <select
          value={dateRange}
          onChange={(e) => setDateRange(e.target.value as DateRangeOption)}
          aria-label="Date range"
          className="px-2.5 py-1.5 text-xs font-medium bg-surface-elevated border border-border rounded-lg text-text-primary focus:outline-none focus:border-primary cursor-pointer"
        >
          <option value="15m">15m</option>
          <option value="1h">1h</option>
          <option value="24h">24h</option>
          <option value="7d">7d</option>
          <option value="30d">30d</option>
        </select>

        <div className="hidden sm:flex items-center rounded-lg border border-border bg-surface-elevated overflow-hidden text-xs">
          <button
            onClick={handleManualRefresh}
            title="Refresh data"
            className="p-2 text-text-muted hover:text-text-primary transition-colors"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", isRefreshing && "animate-spin text-primary")} />
          </button>
          <select
            value={autoRefreshInterval}
            onChange={(e) => setAutoRefreshInterval(Number(e.target.value))}
            aria-label="Auto refresh interval"
            className="bg-transparent pr-2 py-1.5 text-text-muted focus:outline-none cursor-pointer text-xs"
          >
            <option value={0}>Off</option>
            <option value={10}>10s</option>
            <option value={30}>30s</option>
            <option value={60}>1m</option>
          </select>
        </div>

        <button
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          aria-label="Toggle theme"
          className="p-2 rounded-lg border border-border text-text-muted hover:text-text-primary bg-surface-elevated transition-colors"
        >
          {mounted ? (
            theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />
          ) : (
            <div className="w-4 h-4" />
          )}
        </button>

        <Link
          href="/control/complaints"
          title="Open complaints inbox"
          className="p-2 rounded-lg border border-border text-text-muted hover:text-text-primary bg-surface-elevated transition-colors inline-flex items-center justify-center"
        >
          <Bell className="w-4 h-4" />
        </Link>
      </div>
    </header>
  );
}
