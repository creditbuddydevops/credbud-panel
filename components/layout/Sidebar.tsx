"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  LayoutDashboard,
  Radio,
  Bug,
  ScrollText,
  Globe,
  Gauge,
  Users,
  MonitorSmartphone,
  Database,
  BarChart3,
  Filter,
  Smartphone,
  MapPin,
  BellRing,
  Siren,
  ToggleRight,
  Megaphone,
  Send,
  Timer,
  Flame,
  ShieldCheck,
  UserCog,
  Settings,
  BookMarked,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  LogOut,
  Palette,
  LayoutTemplate,
  Tv,
  WalletCards,
  Gift,
  BookOpen,
  MessageSquareWarning,
  Image as ImageIcon,
} from "lucide-react";
import { useUiStore } from "@/store/useUiStore";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useSystemAlerts } from "@/hooks/queries/useSystemAlerts";
import { cn } from "@/lib/utils";

interface NavItem {
  title: string;
  href: string;
  icon: React.ElementType;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const navSections: NavSection[] = [
  {
    title: "App Control",
    items: [
      { title: "Overview", href: "/", icon: LayoutDashboard },
      { title: "UI & Festivals", href: "/control/events", icon: Palette },
      { title: "Banners & Popups", href: "/control/banners", icon: LayoutTemplate },
      { title: "Ads & Sponsors", href: "/control/ads", icon: Tv },
      { title: "Borrow", href: "/control/borrow", icon: WalletCards },
      { title: "Earn & Rewards", href: "/control/earn", icon: Gift },
      { title: "Learn Academy", href: "/control/learn", icon: BookOpen },
      { title: "Media & R2", href: "/media", icon: ImageIcon },
      { title: "Complaints", href: "/control/complaints", icon: MessageSquareWarning },
    ],
  },
  {
    title: "Monitor",
    items: [
      { title: "Real-time", href: "/realtime", icon: Radio },
      { title: "Errors", href: "/errors", icon: Bug },
      { title: "Logs", href: "/logs", icon: ScrollText },
      { title: "API Health", href: "/api-health", icon: Globe },
      { title: "Users", href: "/users", icon: Users },
    ],
  },
  {
    title: "Operations",
    items: [
      { title: "Feature Flags", href: "/flags", icon: ToggleRight },
      { title: "Notifications", href: "/notifications", icon: Send },
      { title: "Alerts", href: "/alerts", icon: BellRing },
      { title: "Incidents", href: "/incidents", icon: Siren },
    ],
  },
  {
    title: "Platform",
    items: [
      { title: "Team", href: "/team", icon: UserCog },
      { title: "Security & Audit", href: "/audit", icon: ShieldCheck },
      { title: "Settings", href: "/settings", icon: Settings },
      { title: "Docs", href: "/docs", icon: BookMarked },
    ],
  },
];

const advancedItems: NavItem[] = [
  { title: "User Sessions", href: "/sessions", icon: MonitorSmartphone },
  { title: "Data Browser", href: "/data", icon: Database },
  { title: "Analytics", href: "/analytics", icon: BarChart3 },
  { title: "Retention", href: "/retention", icon: Filter },
  { title: "Devices", href: "/devices", icon: Smartphone },
  { title: "Geography", href: "/geography", icon: MapPin },
  { title: "Performance", href: "/performance", icon: Gauge },
  { title: "Announcements", href: "/announcements", icon: Megaphone },
  { title: "Functions", href: "/functions", icon: Timer },
  { title: "Firebase & Costs", href: "/usage", icon: Flame },
  { title: "BigQuery Setup", href: "/settings/bigquery", icon: Database },
];

export function Sidebar() {
  const pathname = usePathname();
  const { sidebarCollapsed, toggleSidebar } = useUiStore();
  const currentUser = useCurrentUser();
  const { counts } = useSystemAlerts();
  const unresolvedIssues = counts.unresolvedIssues;
  const openComplaints = counts.openComplaints;

  const isOnAdvanced = advancedItems.some(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );
  const [showAdvanced, setShowAdvanced] = useState(isOnAdvanced);

  const renderItem = (item: NavItem) => {
    const Icon = item.icon;
    const isActive =
      item.href === "/"
        ? pathname === "/"
        : pathname === item.href || pathname.startsWith(`${item.href}/`);

    return (
      <Link
        key={item.href}
        href={item.href}
        prefetch={true}
        title={sidebarCollapsed ? item.title : undefined}
        className={cn(
          "flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors duration-150 group",
          isActive
            ? "bg-primary text-primary-foreground font-semibold"
            : "text-text-muted hover:text-text-primary hover:bg-surface-elevated"
        )}
      >
        <Icon
          className={cn(
            "h-4 w-4 shrink-0",
            isActive
              ? "text-primary-foreground"
              : "text-text-muted group-hover:text-text-primary"
          )}
        />
        {!sidebarCollapsed && <span className="truncate flex-1">{item.title}</span>}
        {!sidebarCollapsed && item.href === "/errors" && unresolvedIssues > 0 && (
          <span className="ml-auto px-1.5 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-danger/15 text-danger border border-danger/30">
            {unresolvedIssues}
          </span>
        )}
        {!sidebarCollapsed && item.href === "/control/complaints" && openComplaints > 0 && (
          <span className="ml-auto px-1.5 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-warning/15 text-warning border border-warning/30">
            {openComplaints}
          </span>
        )}
      </Link>
    );
  };

  return (
    <aside
      className={cn(
        "relative flex flex-col border-r border-border bg-surface select-none transition-all duration-200 ease-out z-30 shrink-0",
        sidebarCollapsed ? "w-[72px]" : "w-[244px]"
      )}
    >
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between px-4 border-b border-border">
        <Link href="/" className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-lime text-brand-carbon shrink-0">
            <Activity className="h-5 w-5" />
          </div>
          {!sidebarCollapsed && (
            <div className="flex flex-col min-w-0">
              <span className="font-display text-base font-bold tracking-tight text-text-primary truncate leading-none">
                Creditbuddy
              </span>
              <span className="font-mono text-[10px] text-text-muted mt-1 truncate">
                creditbuddy-main
              </span>
            </div>
          )}
        </Link>
        <button
          onClick={toggleSidebar}
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors shrink-0"
        >
          {sidebarCollapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Navigation groups */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navSections.map((section) => (
          <div key={section.title} className="space-y-1">
            {!sidebarCollapsed && (
              <p className="px-3 text-[11px] font-medium text-text-muted mb-1.5">
                {section.title}
              </p>
            )}
            <nav className="space-y-0.5">{section.items.map(renderItem)}</nav>
          </div>
        ))}

        {/* Collapsible secondary telemetry links */}
        <div className="space-y-1 pt-2 border-t border-border/70">
          {!sidebarCollapsed ? (
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="w-full flex items-center justify-between px-3 py-1.5 text-[11px] font-medium text-text-muted hover:text-text-primary transition-colors"
            >
              <span>More tools</span>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 transition-transform duration-150",
                  showAdvanced || isOnAdvanced ? "rotate-180" : ""
                )}
              />
            </button>
          ) : null}
          {(showAdvanced || isOnAdvanced) && (
            <nav className="space-y-0.5">{advancedItems.map(renderItem)}</nav>
          )}
        </div>
      </div>

      {/* Footer user profile */}
      <div className="border-t border-border p-3 bg-surface">
        <div className="flex items-center justify-between gap-2 px-1 py-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-brand-lavender text-brand-carbon font-bold flex items-center justify-center shrink-0 text-xs">
              {currentUser.initials}
            </div>
            {!sidebarCollapsed && (
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-semibold text-text-primary truncate">
                  {currentUser.displayName}
                </span>
                <span className="text-[11px] font-mono text-text-muted truncate">
                  {currentUser.role}
                </span>
              </div>
            )}
          </div>
          <button
            onClick={currentUser.logout}
            title="Sign out"
            className="text-text-muted hover:text-danger transition-colors p-1.5 rounded-lg hover:bg-surface-elevated"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
