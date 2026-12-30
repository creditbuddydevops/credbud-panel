"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import {
  LayoutDashboard,
  Radio,
  Bug,
  ScrollText,
  Globe,
  Gauge,
  Users,
  Database,
  BarChart3,
  ToggleRight,
  BellRing,
  ShieldCheck,
  Settings,
  LifeBuoy,
  Search,
} from "lucide-react";
import { useUiStore } from "@/store/useUiStore";
import { toast } from "sonner";

export function CommandPalette() {
  const router = useRouter();
  const { isCommandPaletteOpen, setCommandPaletteOpen, isReadOnlyMode, setReadOnlyMode } =
    useUiStore();

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setCommandPaletteOpen(!isCommandPaletteOpen);
      }
    };

    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [isCommandPaletteOpen, setCommandPaletteOpen]);

  if (!isCommandPaletteOpen) return null;

  const navigateTo = (path: string) => {
    setCommandPaletteOpen(false);
    router.push(path);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-24 bg-black/60 backdrop-blur-none p-4 animate-in fade-in duration-150">
      <div
        className="fixed inset-0"
        onClick={() => setCommandPaletteOpen(false)}
      />
      <div className="relative w-full max-w-xl rounded-2xl border border-border bg-surface shadow-2xl overflow-hidden z-10">
        <Command label="Global Command Menu" className="w-full">
          <div className="flex items-center px-4 border-b border-border">
            <Search className="w-4 h-4 text-text-muted mr-3 shrink-0" />
            <Command.Input
              placeholder="Type a command, page, or search term..."
              className="w-full py-3.5 bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
              autoFocus
            />
          </div>

          <Command.List className="max-h-80 overflow-y-auto p-2 text-xs">
            <Command.Empty className="py-6 text-center text-text-muted">
              No results found.
            </Command.Empty>

            <Command.Group heading="Navigation" className="text-text-muted font-semibold px-2 py-1.5 uppercase text-[10px]">
              <Command.Item
                onSelect={() => navigateTo("/")}
                className="flex items-center gap-3 px-3 py-2 rounded-xl text-text-primary hover:bg-surface-elevated cursor-pointer"
              >
                <LayoutDashboard className="w-4 h-4 text-text-muted" />
                <span>Overview Dashboard</span>
              </Command.Item>
              <Command.Item
                onSelect={() => navigateTo("/realtime")}
                className="flex items-center gap-3 px-3 py-2 rounded-xl text-text-primary hover:bg-surface-elevated cursor-pointer"
              >
                <Radio className="w-4 h-4 text-success" />
                <span>Live Real-time Feed</span>
              </Command.Item>
              <Command.Item
                onSelect={() => navigateTo("/errors")}
                className="flex items-center gap-3 px-3 py-2 rounded-xl text-text-primary hover:bg-surface-elevated cursor-pointer"
              >
                <Bug className="w-4 h-4 text-danger" />
                <span>Crashes & Error Issues</span>
              </Command.Item>
              <Command.Item
                onSelect={() => navigateTo("/logs")}
                className="flex items-center gap-3 px-3 py-2 rounded-xl text-text-primary hover:bg-surface-elevated cursor-pointer"
              >
                <ScrollText className="w-4 h-4 text-text-muted" />
                <span>Log Explorer</span>
              </Command.Item>
              <Command.Item
                onSelect={() => navigateTo("/api-health")}
                className="flex items-center gap-3 px-3 py-2 rounded-xl text-text-primary hover:bg-surface-elevated cursor-pointer"
              >
                <Globe className="w-4 h-4 text-accent" />
                <span>API Health & Uptime</span>
              </Command.Item>
              <Command.Item
                onSelect={() => navigateTo("/users")}
                className="flex items-center gap-3 px-3 py-2 rounded-xl text-text-primary hover:bg-surface-elevated cursor-pointer"
              >
                <Users className="w-4 h-4 text-primary" />
                <span>Users Directory</span>
              </Command.Item>
              <Command.Item
                onSelect={() => navigateTo("/data")}
                className="flex items-center gap-3 px-3 py-2 rounded-xl text-text-primary hover:bg-surface-elevated cursor-pointer"
              >
                <Database className="w-4 h-4 text-text-muted" />
                <span>Firestore Data Browser</span>
              </Command.Item>
            </Command.Group>

            <Command.Group heading="Quick Actions" className="text-text-muted font-semibold px-2 py-1.5 uppercase text-[10px] mt-2">
              <Command.Item
                onSelect={() => {
                  setReadOnlyMode(!isReadOnlyMode);
                  setCommandPaletteOpen(false);
                  toast.info(`Read-only mode ${!isReadOnlyMode ? "enabled" : "disabled"}`);
                }}
                className="flex items-center gap-3 px-3 py-2 rounded-xl text-text-primary hover:bg-surface-elevated cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-warning" />
                <span>Toggle Global Read-Only Mode</span>
              </Command.Item>
              <Command.Item
                onSelect={() => navigateTo("/flags")}
                className="flex items-center gap-3 px-3 py-2 rounded-xl text-text-primary hover:bg-surface-elevated cursor-pointer"
              >
                <ToggleRight className="w-4 h-4 text-accent" />
                <span>Configure Feature Flags</span>
              </Command.Item>
              <Command.Item
                onSelect={() => navigateTo("/alerts")}
                className="flex items-center gap-3 px-3 py-2 rounded-xl text-text-primary hover:bg-surface-elevated cursor-pointer"
              >
                <BellRing className="w-4 h-4 text-danger" />
                <span>Create New Alert Rule</span>
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
