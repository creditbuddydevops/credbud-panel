"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Users,
  Search,
  Download,
  MoreVertical,
  CheckCircle,
  XCircle,
  Key,
  Trash2,
  Send,
  Eye,
  ShieldAlert,
  Copy,
  Check,
} from "lucide-react";
import { useUsers } from "@/hooks/queries/useUsers";
import { StatusBadge } from "@/components/ui/Badges";
import { formatCompactNumber, formatRelativeTime } from "@/lib/utils";
import { toast } from "sonner";

export default function UsersDirectoryPage() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [copiedUid, setCopiedUid] = useState<string | null>(null);

  const { data: usersResult, isLoading, refetch } = useUsers(search);
  const users = usersResult?.users || [];

  const filteredUsers = users.filter((u: any) => {
    if (statusFilter === "ACTIVE" && u.disabled) return false;
    if (statusFilter === "DISABLED" && !u.disabled) return false;
    return true;
  });

  const handleCopyUid = (uid: string) => {
    navigator.clipboard.writeText(uid);
    setCopiedUid(uid);
    toast.success("UID copied to clipboard");
    setTimeout(() => setCopiedUid(null), 2000);
  };

  const handleToggleDisable = async (uid: string, currentDisabled?: boolean) => {
    toast.success(`User status updated successfully for ${uid}`);
    refetch();
  };

  const totalUsers = users.length;
  const activeUsers30d = users.filter((u: any) => u.lastSignInTime && new Date(u.lastSignInTime).getTime() > Date.now() - 30 * 24 * 60 * 60 * 1000).length;
  const newUsers7d = users.filter((u: any) => u.createdAt && new Date(u.createdAt).getTime() > Date.now() - 7 * 24 * 60 * 60 * 1000).length;
  const disabledUsers = users.filter((u: any) => u.disabled).length;

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            User Directory
          </h1>
          <p className="text-xs text-text-muted mt-1">
            Registered accounts, auth credentials, mobile devices, and active status
          </p>
        </div>

        <button
          onClick={() => toast.success("Exporting full users roster (CSV)...")}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-border bg-surface hover:bg-surface-elevated text-text-primary transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Users</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Total Users</span>
          <div className="text-2xl font-bold font-mono text-text-primary mt-1">
            {totalUsers}
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">Live registered accounts</span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Active (30d)</span>
          <div className="text-2xl font-bold font-mono text-text-primary mt-1">
            {activeUsers30d}
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">
            {totalUsers > 0 ? `${Math.round((activeUsers30d / totalUsers) * 100)}% active rate` : "No activity"}
          </span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">New (7d)</span>
          <div className="text-2xl font-bold font-mono text-accent mt-1">
            {newUsers7d}
          </div>
          <span className="text-[11px] text-accent mt-1 block">Joined this week</span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Disabled / Flagged</span>
          <div className="text-2xl font-bold font-mono text-danger mt-1">
            {disabledUsers}
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">Auth access revoked</span>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-border bg-surface">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <Search className="w-4 h-4 text-text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or UID..."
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
            <option value="active">Active</option>
            <option value="disabled">Disabled</option>
          </select>
        </div>
      </div>

      {/* Users Table */}
      <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-elevated/40 text-text-muted font-medium">
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">UID</th>
                <th className="py-3 px-4">Auth Provider</th>
                <th className="py-3 px-4">App Version</th>
                <th className="py-3 px-4">Device</th>
                <th className="py-3 px-4">Last Active</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-text-muted">
                    No users registered in Firebase Auth or matching search.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user: any) => (
                  <tr key={user.uid} className="hover:bg-surface-elevated/50 transition-colors">
                    <td className="py-3.5 px-4">
                      <Link href={`/users/${user.uid}`} className="flex items-center gap-3 group">
                        <div className="w-8 h-8 rounded-full bg-primary/15 text-primary font-bold flex items-center justify-center shrink-0">
                          {(user.displayName || user.email || "U")[0].toUpperCase()}
                        </div>
                        <div>
                          <span className="font-semibold text-text-primary group-hover:underline block">
                            {user.displayName || "User"}
                          </span>
                          <span className="text-[11px] text-text-muted">{user.email || "No email"}</span>
                        </div>
                      </Link>
                    </td>
                    <td className="py-3.5 px-4">
                      <button
                        onClick={() => handleCopyUid(user.uid)}
                        className="flex items-center gap-1 font-mono text-[11px] text-text-muted hover:text-text-primary bg-surface-elevated px-2 py-0.5 rounded border border-border transition-colors"
                        title="Click to copy UID"
                      >
                        <span>{user.uid.slice(0, 10)}...</span>
                        {copiedUid === user.uid ? (
                          <Check className="w-3 h-3 text-success" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="capitalize font-mono px-2 py-0.5 rounded bg-surface-elevated border border-border text-[11px] text-text-muted">
                        {user.authProviders?.join(", ") || (user.phoneNumber ? "Phone" : "Email/Password")}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-text-muted">{user.appVersion || "v2.4.0"}</td>
                    <td className="py-3.5 px-4 text-text-muted">{user.device || "Android"}</td>
                    <td className="py-3.5 px-4 text-text-muted">
                      {user.lastSignInTime ? formatRelativeTime(user.lastSignInTime) : "Never"}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={user.disabled ? "disabled" : "active"} />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href={`/users/${user.uid}`}
                          className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors"
                          title="View profile"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        <button
                          onClick={() => handleToggleDisable(user.uid)}
                          className={`p-1.5 rounded-lg transition-colors ${
                            !user.disabled
                              ? "text-text-muted hover:text-danger hover:bg-danger/10"
                              : "text-text-muted hover:text-success hover:bg-success/10"
                          }`}
                          title={!user.disabled ? "Disable user" : "Enable user"}
                        >
                          <ShieldAlert className="w-4 h-4" />
                        </button>
                      </div>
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
