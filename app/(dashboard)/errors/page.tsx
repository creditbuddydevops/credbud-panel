"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Bug,
  Search,
  CheckCircle,
  EyeOff,
  UserPlus,
  ArrowUpDown,
  Filter,
} from "lucide-react";
import { useIssues } from "@/hooks/queries/useErrors";
import { StatusBadge } from "@/components/ui/Badges";
import { formatRelativeTime } from "@/lib/utils";
import { IssueStatus } from "@/types";
import { toast } from "sonner";

export default function ErrorsListPage() {
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const { data: issuesData, isLoading, refetch } = useIssues(statusFilter);
  const issues = issuesData?.issues || [];

  const handleBulkStatus = (newStatus: IssueStatus) => {
    toast.success(`Updated status to ${newStatus}`);
    setSelectedIds([]);
  };

  const filteredIssues = issues.filter((iss: any) => {
    if (statusFilter !== "ALL" && iss.status?.toLowerCase() !== statusFilter.toLowerCase()) return false;
    if (
      searchQuery &&
      !iss.title?.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !iss.exception?.toLowerCase().includes(searchQuery.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Crashes & Error Tracker
          </h1>
          <p className="text-xs text-text-muted mt-1">
            Issues grouped by unique stack trace fingerprint and exception signature
          </p>
        </div>

        {/* Bulk Action Controls */}
        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2 bg-surface-elevated p-1.5 rounded-xl border border-border">
            <span className="text-xs text-text-muted px-2 font-medium">
              {selectedIds.length} selected
            </span>
            <button
              onClick={() => handleBulkStatus("Resolved")}
              className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-success/15 text-success hover:bg-success/25 transition-colors"
            >
              <CheckCircle className="w-3.5 h-3.5" />
              <span>Resolve</span>
            </button>
            <button
              onClick={() => handleBulkStatus("Ignored")}
              className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-text-muted/15 text-text-muted hover:bg-text-muted/25 transition-colors"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Ignore</span>
            </button>
          </div>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-border bg-surface">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <Search className="w-4 h-4 text-text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by exception class, message, or fingerprint..."
            className="w-full bg-transparent text-xs text-text-primary placeholder:text-text-muted focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium bg-surface-elevated border border-border rounded-xl text-text-primary focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            <option value="Unresolved">Unresolved</option>
            <option value="Investigating">Investigating</option>
            <option value="Resolved">Resolved</option>
            <option value="Ignored">Ignored</option>
          </select>
        </div>
      </div>

      {/* Issues Table */}
      <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-elevated/40 text-text-muted font-medium">
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={
                      selectedIds.length === filteredIssues.length &&
                      filteredIssues.length > 0
                    }
                    onChange={(e) => {
                      setSelectedIds(
                        e.target.checked
                          ? filteredIssues.map((i: any) => i.id)
                          : []
                      );
                    }}
                    className="rounded border-border"
                  />
                </th>
                <th className="py-3 px-4">Issue Details</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Events</th>
                <th className="py-3 px-4 text-right">Users</th>
                <th className="py-3 px-4">Last Seen</th>
                <th className="py-3 px-4">Assignee</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-8 px-4 text-center text-text-muted">
                    Loading crash reports...
                  </td>
                </tr>
              ) : filteredIssues.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 px-4 text-center text-text-muted">
                    No issues match the current filters.
                  </td>
                </tr>
              ) : (
                filteredIssues.map((iss: any) => {
                  const versions: string[] = Array.isArray(iss.versions)
                    ? iss.versions
                    : Array.isArray(iss.appVersions)
                    ? iss.appVersions
                    : [];
                  const fp = String(iss.fingerprint || iss.id || "");
                  return (
                    <tr
                      key={iss.id}
                      className="hover:bg-surface-elevated/50 transition-colors group"
                    >
                      <td className="py-3.5 px-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(iss.id)}
                          onChange={(e) => {
                            setSelectedIds(
                              e.target.checked
                                ? [...selectedIds, iss.id]
                                : selectedIds.filter((id) => id !== iss.id)
                            );
                          }}
                          className="rounded border-border"
                        />
                      </td>
                      <td className="py-3.5 px-4 max-w-md">
                        <Link
                          href={`/errors/${fp}`}
                          className="block hover:underline"
                        >
                          <div className="font-semibold text-text-primary text-xs font-mono truncate">
                            {iss.exceptionClass || iss.exception || "Exception"}
                          </div>
                          <p className="text-text-muted text-[11px] font-mono truncate mt-0.5">
                            {iss.title}
                          </p>
                          <div className="flex items-center gap-2 mt-1.5 text-[10px] text-text-muted">
                            <span className="font-mono bg-surface-elevated px-1.5 py-0.5 rounded border border-border">
                              {fp.slice(0, 8)}
                            </span>
                            <span>Versions: {versions.length ? versions.join(", ") : "—"}</span>
                          </div>
                        </Link>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={iss.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold text-text-primary">
                        {iss.occurrences ?? iss.count ?? 0}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-text-muted">
                        {iss.usersAffected ?? 0}
                      </td>
                      <td className="py-3.5 px-4 text-text-muted">
                        {formatRelativeTime(iss.lastSeen)}
                      </td>
                      <td className="py-3.5 px-4">
                        {iss.assignee ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-text-primary">
                            <span className="w-5 h-5 rounded-full bg-primary/20 text-primary font-bold text-[10px] flex items-center justify-center">
                              {iss.assignee.name[0]}
                            </span>
                            <span>{iss.assignee.name.split(" ")[0]}</span>
                          </span>
                        ) : (
                          <span className="text-text-muted/60 text-xs">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
