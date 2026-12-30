"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ShieldCheck,
  Search,
  RotateCcw,
  CheckCircle,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { apiFetch } from "@/lib/apiFetch";
import { AuditLogItem } from "@/types";
import { formatRelativeTime } from "@/lib/utils";
import { toast } from "sonner";

interface AuditPayload {
  logs: AuditLogItem[];
  activeAuditorCount: number;
  activeSessionCount: number;
}

export default function SecurityAuditPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [activeAuditorCount, setActiveAuditorCount] = useState(0);
  const [activeSessionCount, setActiveSessionCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [revoking, setRevoking] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [search, setSearch] = useState("");

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await apiFetch<{ data: AuditPayload }>("/api/ops/audit");
      setLogs(Array.isArray(res.data?.logs) ? res.data.logs : []);
      setActiveAuditorCount(Number(res.data?.activeAuditorCount || 0));
      setActiveSessionCount(Number(res.data?.activeSessionCount || 0));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load audit trail");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAudit();
  }, [loadAudit]);

  const filteredLogs = logs.filter((l) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      l.actorEmail?.toLowerCase().includes(q) ||
      l.action?.toLowerCase().includes(q) ||
      l.target?.toLowerCase().includes(q)
    );
  });

  const handleRevokeAll = async () => {
    const confirmed = window.confirm(
      "Revoke all other active auditor sessions and force re-authentication with 2FA?"
    );
    if (!confirmed) return;

    setRevoking(true);
    try {
      const res = await apiFetch<{ revokedSessions: number; affectedUsers: number }>(
        "/api/ops/audit",
        {
          method: "POST",
          body: JSON.stringify({ action: "revoke_all_sessions", includeSelf: false }),
        }
      );
      toast.success(
        `Revoked ${res.revokedSessions} session(s) across ${res.affectedUsers} team member(s)`
      );
      await loadAudit();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Session revocation failed");
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Security governance & audit trail
          </h1>
          <p className="text-xs text-text-muted mt-1">
            Server-verified log of administrative operations, MFA sessions, and remote configuration changes
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadAudit}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-border bg-surface hover:bg-surface-elevated text-text-primary transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            disabled={revoking}
            onClick={handleRevokeAll}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-danger hover:bg-danger/90 text-white transition-colors disabled:opacity-50"
          >
            {revoking ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RotateCcw className="w-3.5 h-3.5" />
            )}
            <span>Revoke other sessions</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl border border-border bg-surface space-y-2">
          <div className="flex items-center gap-2 text-success">
            <CheckCircle className="w-4 h-4" />
            <span className="text-xs font-semibold">Server-only audit writes</span>
          </div>
          <p className="text-xs text-text-muted">
            All reads and mutations go through authenticated Admin SDK routes with strict RBAC and 2FA enforcement.
          </p>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface space-y-2">
          <div className="flex items-center gap-2 text-text-primary">
            <ShieldCheck className="w-4 h-4 text-accent" />
            <span className="text-xs font-semibold">Active auditors</span>
          </div>
          <p className="text-xs text-text-muted">
            <span className="font-mono font-semibold text-text-primary">{activeAuditorCount}</span> active team member(s) recorded in{" "}
            <code className="font-mono text-[10px]">auditor</code>.
          </p>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface space-y-2">
          <div className="flex items-center gap-2 text-text-primary">
            <ShieldCheck className="w-4 h-4 text-success" />
            <span className="text-xs font-semibold">Active MFA sessions</span>
          </div>
          <p className="text-xs text-text-muted">
            <span className="font-mono font-semibold text-text-primary">{activeSessionCount}</span> unrevoked session(s) currently valid in{" "}
            <code className="font-mono text-[10px]">auditor_sessions</code>.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl border border-danger/30 bg-danger/10 text-xs text-danger">
          {errorMsg}
        </div>
      )}

      <div className="rounded-2xl border border-border bg-surface overflow-hidden">
        <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-text-primary">
            Admin action history (<code className="font-mono text-xs">admin_audit</code>)
          </h3>
          <div className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-text-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search actor, action, or target..."
              className="bg-surface-elevated border border-border rounded-xl px-3 py-1.5 text-xs text-text-primary placeholder:text-text-muted focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-elevated/40 text-text-muted font-medium">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Target resource</th>
                <th className="py-3 px-4">IP address</th>
                <th className="py-3 px-4">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-text-muted">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                    Loading audit trail...
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-text-muted">
                    No matching audit records found.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-elevated/50 transition-colors">
                    <td className="py-3.5 px-4 font-mono text-text-muted whitespace-nowrap">
                      {log.timestamp ? formatRelativeTime(log.timestamp) : "—"}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-semibold text-text-primary block">{log.actorEmail}</span>
                      <span className="font-mono text-[10px] text-text-muted">{log.actorUid}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-mono font-bold text-text-primary px-2 py-0.5 rounded bg-surface-elevated border border-border text-[11px]">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-text-primary">{log.target}</td>
                    <td className="py-3.5 px-4 font-mono text-text-muted">{log.ip || "—"}</td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-text-muted max-w-xs truncate">
                      {log.after ? JSON.stringify(log.after) : "—"}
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
