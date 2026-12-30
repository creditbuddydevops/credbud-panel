"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Search,
  Download,
  Filter,
  X,
  Copy,
  Check,
  Terminal,
  Table as TableIcon,
  AlignLeft,
  ChevronRight,
  ExternalLink,
  BellRing,
  Bug,
} from "lucide-react";
import { AreaChart, Area, ResponsiveContainer, XAxis } from "recharts";
import { useLogs } from "@/hooks/queries/useLogs";
import { SeverityBadge, HttpStatusChip } from "@/components/ui/Badges";
import { JsonViewer } from "@/components/ui/JsonViewer";
import { formatRelativeTime } from "@/lib/utils";
import { LogEntry, Severity } from "@/types";
import { toast } from "sonner";

export default function LogsExplorerPage() {
  const [search, setSearch] = useState("");
  const [selectedLevel, setSelectedLevel] = useState<string>("ALL");
  const [viewMode, setViewMode] = useState<"table" | "compact" | "terminal">("table");
  const [activeLog, setActiveLog] = useState<any>(null);
  const [mounted, setMounted] = useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const { data: logsResult, isLoading, refetch } = useLogs({
    level: selectedLevel !== "ALL" ? selectedLevel : undefined,
    text: search || undefined,
    limit: 100,
  });

  const filteredLogs = logsResult?.data || [];

  // Group real logs into 10-minute buckets over the last 60 minutes
  const now = Date.now();
  const buckets = [
    { t: "50m", start: now - 60 * 60 * 1000, end: now - 50 * 60 * 1000, count: 0 },
    { t: "40m", start: now - 50 * 60 * 1000, end: now - 40 * 60 * 1000, count: 0 },
    { t: "30m", start: now - 40 * 60 * 1000, end: now - 30 * 60 * 1000, count: 0 },
    { t: "20m", start: now - 30 * 60 * 1000, end: now - 20 * 60 * 1000, count: 0 },
    { t: "10m", start: now - 20 * 60 * 1000, end: now - 10 * 60 * 1000, count: 0 },
    { t: "Now", start: now - 10 * 60 * 1000, end: now, count: 0 },
  ];

  filteredLogs.forEach((log: any) => {
    const ts = new Date(log.timestamp || log.time || 0).getTime();
    for (const b of buckets) {
      if (ts >= b.start && ts < b.end) {
        b.count += 1;
        break;
      }
    }
  });

  const histogramData = buckets.map(({ t, count }) => ({ t, count }));

  const handleExport = (format: "csv" | "json") => {
    toast.success(`Exporting logs dataset as .${format}...`);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Log Explorer
          </h1>
          <p className="text-xs text-text-muted mt-1">
            Query and analyze distributed client-side logs streamed from Android devices
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* View Mode Toggle */}
          <div className="flex items-center rounded-xl border border-border bg-surface p-1 text-xs">
            <button
              onClick={() => setViewMode("table")}
              className={`p-1.5 rounded-lg transition-colors ${
                viewMode === "table" ? "bg-primary text-white" : "text-text-muted hover:text-text-primary"
              }`}
              title="Table view"
            >
              <TableIcon className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode("compact")}
              className={`p-1.5 rounded-lg transition-colors ${
                viewMode === "compact" ? "bg-primary text-white" : "text-text-muted hover:text-text-primary"
              }`}
              title="Compact view"
            >
              <AlignLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode("terminal")}
              className={`p-1.5 rounded-lg transition-colors ${
                viewMode === "terminal" ? "bg-primary text-white" : "text-text-muted hover:text-text-primary"
              }`}
              title="Raw terminal view"
            >
              <Terminal className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={() => handleExport("json")}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-border bg-surface hover:bg-surface-elevated text-text-primary transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* Log Volume Histogram Strip */}
      <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
        <div className="flex items-center justify-between text-xs text-text-muted mb-2">
          <span>Log Volume Timeline (last 60m)</span>
          <span className="font-mono">{filteredLogs.length} total events</span>
        </div>
        <div className="h-16 w-full">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={histogramData}>
                <Area type="monotone" dataKey="count" stroke="#6366F1" fill="#6366F1" fillOpacity={0.2} />
                <XAxis dataKey="t" stroke="#64748B" fontSize={10} tickLine={false} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full w-full bg-surface-elevated/40 rounded-xl" />
          )}
        </div>
      </div>

      {/* Query Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-border bg-surface">
        <div className="flex items-center gap-2 flex-1 max-w-lg">
          <Search className="w-4 h-4 text-text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by keyword, tag, UID, exception, or URL..."
            className="w-full bg-transparent text-xs text-text-primary placeholder:text-text-muted focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedLevel}
            onChange={(e) => setSelectedLevel(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium bg-surface-elevated border border-border rounded-xl text-text-primary focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Levels</option>
            <option value="FATAL">FATAL</option>
            <option value="ERROR">ERROR</option>
            <option value="WARN">WARN</option>
            <option value="INFO">INFO</option>
            <option value="DEBUG">DEBUG</option>
          </select>
        </div>
      </div>

      {/* Main Viewport */}
      {viewMode === "terminal" ? (
        <div className="rounded-2xl border border-border bg-[#090D16] p-4 font-mono text-xs max-h-[600px] overflow-y-auto space-y-1.5">
          {filteredLogs.map((log: any) => (
            <div
              key={log.id}
              onClick={() => setActiveLog(log)}
              className="flex items-start gap-3 hover:bg-white/5 py-1 px-2 rounded cursor-pointer transition-colors"
            >
              <span className="text-text-muted select-none">{log.timestamp.slice(11, 19)}</span>
              <SeverityBadge severity={log.level} />
              <span className="text-text-muted">[{log.tag}]</span>
              <span className="text-text-primary flex-1">{log.message}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-surface-elevated/40 text-text-muted font-medium">
                  <th className="py-3 px-4">Level</th>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Tag</th>
                  <th className="py-3 px-4">Message</th>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Device</th>
                  <th className="py-3 px-4">Version</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredLogs.map((log: any) => (
                  <tr
                    key={log.id}
                    onClick={() => setActiveLog(log)}
                    className="hover:bg-surface-elevated/50 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4">
                      <SeverityBadge severity={log.level} />
                    </td>
                    <td className="py-3 px-4 font-mono text-text-muted">
                      {formatRelativeTime(log.timestamp)}
                    </td>
                    <td className="py-3 px-4 font-mono text-text-primary font-medium">
                      {log.tag}
                    </td>
                    <td className="py-3 px-4 font-mono text-text-muted max-w-sm truncate">
                      {log.message}
                    </td>
                    <td className="py-3 px-4 font-mono text-primary">
                      {log.userId ? (
                        <Link
                          href={`/users/${log.userId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="hover:underline"
                        >
                          {log.userId}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-3 px-4 text-text-muted">{log.device}</td>
                    <td className="py-3 px-4 font-mono text-text-muted">
                      {log.appVersion}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Log Detail Drawer (Right slide-over) */}
      {activeLog && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 animate-in fade-in duration-150">
          <div
            className="fixed inset-0"
            onClick={() => setActiveLog(null)}
          />
          <div className="relative w-full max-w-lg bg-surface border-l border-border h-full shadow-2xl flex flex-col z-10 overflow-y-auto">
            {/* Drawer Header */}
            <div className="flex items-center justify-between p-4 border-b border-border bg-surface-elevated">
              <div className="flex items-center gap-2">
                <SeverityBadge severity={activeLog.level} />
                <span className="font-mono text-xs font-semibold text-text-primary">
                  {activeLog.tag}
                </span>
              </div>
              <button
                onClick={() => setActiveLog(null)}
                className="p-1 rounded-lg text-text-muted hover:text-text-primary transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Content */}
            <div className="p-6 space-y-6 flex-1 text-xs">
              <div>
                <h4 className="text-text-muted font-medium mb-1">Message</h4>
                <p className="p-3 rounded-xl bg-surface-elevated border border-border font-mono text-text-primary leading-relaxed break-all">
                  {activeLog.message}
                </p>
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl border border-border bg-surface-elevated">
                  <span className="text-[10px] text-text-muted block">Timestamp</span>
                  <span className="font-mono text-text-primary">{activeLog.timestamp}</span>
                </div>
                <div className="p-3 rounded-xl border border-border bg-surface-elevated">
                  <span className="text-[10px] text-text-muted block">App Version</span>
                  <span className="font-mono text-text-primary">{activeLog.appVersion}</span>
                </div>
                <div className="p-3 rounded-xl border border-border bg-surface-elevated">
                  <span className="text-[10px] text-text-muted block">Device & OS</span>
                  <span className="text-text-primary truncate block">{activeLog.device}</span>
                </div>
                <div className="p-3 rounded-xl border border-border bg-surface-elevated">
                  <span className="text-[10px] text-text-muted block">User ID</span>
                  <span className="font-mono text-primary">{activeLog.userId || "Anonymous"}</span>
                </div>
              </div>

              {/* Raw JSON */}
              <div className="space-y-2">
                <h4 className="text-text-muted font-medium">Log Record Payload</h4>
                <JsonViewer data={activeLog} />
              </div>

              {/* Actions */}
              <div className="pt-4 border-t border-border flex items-center gap-2">
                <button
                  onClick={() => {
                    toast.success("Drafting issue from log entry...");
                    setActiveLog(null);
                  }}
                  className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-primary text-white font-medium hover:bg-primary-hover transition-colors"
                >
                  <Bug className="w-4 h-4" />
                  <span>Create Issue</span>
                </button>
                <button
                  onClick={() => {
                    toast.info("Configuring alert rule condition for this log tag...");
                    setActiveLog(null);
                  }}
                  className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-border bg-surface-elevated text-text-primary font-medium hover:bg-border/60 transition-colors"
                >
                  <BellRing className="w-4 h-4" />
                  <span>Alert From This</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
