"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Plus,
  AlertTriangle,
  ShieldAlert,
  Info,
  Power,
  Trash2,
  ArrowUpRight,
  CheckCircle,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { SeverityBadge } from "@/components/ui/Badges";
import { useSystemAlerts } from "@/hooks/queries/useSystemAlerts";
import { apiFetch } from "@/lib/apiFetch";
import { formatRelativeTime } from "@/lib/utils";
import { AlertRule } from "@/types";
import { toast } from "sonner";

export default function AlertsPage() {
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [showBuilder, setShowBuilder] = useState(false);
  const { activeAlerts, dismiss } = useSystemAlerts();

  const [ruleName, setRuleName] = useState("");
  const [ruleMetric, setRuleMetric] = useState("crash_free_pct");
  const [ruleOperator, setRuleOperator] = useState<">" | "<" | "==" | ">=">("<");
  const [ruleThreshold, setRuleThreshold] = useState(99.0);
  const [ruleWindow, setRuleWindow] = useState(15);
  const [ruleSeverity, setRuleSeverity] = useState<"FATAL" | "ERROR" | "WARN">("FATAL");

  const loadRules = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await apiFetch<{ data: AlertRule[] }>("/api/ops/alerts");
      setRules(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load alert rules");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  const handleToggleRule = async (rule: AlertRule) => {
    setBusyId(rule.id);
    try {
      const res = await apiFetch<{ data: AlertRule }>("/api/ops/alerts", {
        method: "PATCH",
        body: JSON.stringify({ id: rule.id, enabled: !rule.enabled }),
      });
      setRules((prev) => prev.map((r) => (r.id === rule.id ? res.data : r)));
      toast.success(`Rule "${rule.name}" ${!rule.enabled ? "enabled" : "muted"}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update rule");
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRule = async (rule: AlertRule) => {
    setBusyId(rule.id);
    try {
      await apiFetch(`/api/ops/alerts?id=${encodeURIComponent(rule.id)}`, {
        method: "DELETE",
      });
      setRules((prev) => prev.filter((r) => r.id !== rule.id));
      toast.success(`Deleted rule "${rule.name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete rule");
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim()) return;

    setSubmitting(true);
    try {
      const res = await apiFetch<{ data: AlertRule }>("/api/ops/alerts", {
        method: "POST",
        body: JSON.stringify({
          name: ruleName.trim(),
          metric: ruleMetric,
          operator: ruleOperator,
          threshold: Number(ruleThreshold),
          windowMin: Number(ruleWindow),
          severity: ruleSeverity,
          channels: ["Email"],
          enabled: true,
          cooldownMin: 30,
        }),
      });
      setRules((prev) => [res.data, ...prev]);
      setShowBuilder(false);
      setRuleName("");
      toast.success("Alert rule saved to Firestore");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create alert rule");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Alert rules & escalation
          </h1>
          <p className="text-xs text-text-muted mt-1">
            Threshold rules stored in Firestore and checked alongside live system warnings
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadRules}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-border bg-surface hover:bg-surface-elevated text-text-primary transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBuilder(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New rule</span>
          </button>
        </div>
      </div>

      {activeAlerts.length === 0 ? (
        <div className="p-4 rounded-xl border border-border bg-surface flex items-center gap-3 text-xs text-text-muted">
          <CheckCircle className="w-4 h-4 text-success shrink-0" />
          <span>No active warnings right now. All monitored signals are clear.</span>
        </div>
      ) : (
        <div className="space-y-3">
          {activeAlerts.map((alert) => {
            const isCritical = alert.severity === "critical";
            const Icon = isCritical ? ShieldAlert : alert.severity === "warning" ? AlertTriangle : Info;
            return (
              <div
                key={alert.id}
                className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                  isCritical
                    ? "border-danger/30 bg-danger/10"
                    : alert.severity === "warning"
                    ? "border-warning/30 bg-warning/10"
                    : "border-border bg-surface"
                }`}
              >
                <div className="flex items-start gap-3">
                  <Icon
                    className={`w-5 h-5 shrink-0 mt-0.5 ${
                      isCritical ? "text-danger" : alert.severity === "warning" ? "text-warning" : "text-info"
                    }`}
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-semibold ${
                          isCritical ? "text-danger" : alert.severity === "warning" ? "text-warning" : "text-text-primary"
                        }`}
                      >
                        {alert.title}
                      </span>
                      <span className="text-[11px] font-mono text-text-muted">
                        {formatRelativeTime(alert.timestamp)}
                      </span>
                    </div>
                    <p className="text-xs text-text-muted mt-0.5">{alert.detail}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      dismiss(alert);
                      toast.success("Warning dismissed");
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-surface text-text-primary hover:bg-surface-elevated transition-colors"
                  >
                    Dismiss
                  </button>
                  <Link
                    href={alert.href}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary text-primary-foreground"
                  >
                    Inspect <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl border border-danger/30 bg-danger/10 text-xs text-danger">
          {errorMsg}
        </div>
      )}

      <div className="rounded-2xl border border-border bg-surface overflow-hidden">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <h3 className="text-sm font-semibold text-text-primary">Configured alert rules</h3>
          <span className="text-xs font-mono text-text-muted">{rules.length} rules</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-elevated/40 text-text-muted font-medium">
                <th className="py-3 px-4">Rule name</th>
                <th className="py-3 px-4">Condition</th>
                <th className="py-3 px-4">Severity</th>
                <th className="py-3 px-4">Channels</th>
                <th className="py-3 px-4">Cooldown</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-text-muted">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                    Loading rules...
                  </td>
                </tr>
              ) : rules.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-text-muted">
                    No custom alert rules saved yet. Click &quot;New rule&quot; to add one.
                  </td>
                </tr>
              ) : (
                rules.map((rule) => (
                  <tr key={rule.id} className="hover:bg-surface-elevated/50 transition-colors">
                    <td className="py-3.5 px-4 font-semibold text-text-primary">{rule.name}</td>
                    <td className="py-3.5 px-4 font-mono text-text-muted">
                      {rule.metric} {rule.operator} {rule.threshold} ({rule.windowMin}m)
                    </td>
                    <td className="py-3.5 px-4">
                      <SeverityBadge severity={rule.severity} />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        {(rule.channels || []).map((ch) => (
                          <span
                            key={ch}
                            className="px-2 py-0.5 rounded text-[10px] font-semibold bg-surface-elevated border border-border text-text-primary"
                          >
                            {ch}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-text-muted">{rule.cooldownMin}m</td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                          rule.enabled ? "text-success" : "text-text-muted"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            rule.enabled ? "bg-success" : "bg-text-muted"
                          }`}
                        />
                        {rule.enabled ? "Enabled" : "Muted"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === rule.id}
                          onClick={() => handleToggleRule(rule)}
                          className="p-1.5 rounded-lg border border-border bg-surface-elevated hover:bg-border text-text-muted hover:text-text-primary transition-colors disabled:opacity-50"
                          title={rule.enabled ? "Mute alert" : "Enable alert"}
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === rule.id}
                          onClick={() => handleDeleteRule(rule)}
                          className="p-1.5 rounded-lg border border-border bg-surface-elevated hover:bg-danger/10 text-text-muted hover:text-danger transition-colors disabled:opacity-50"
                          title="Delete rule"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      {showBuilder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-surface p-6 space-y-4">
            <h3 className="text-base font-bold text-text-primary">Create alert rule</h3>

            <form onSubmit={handleCreateRule} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="rule-name" className="block text-xs font-medium text-text-primary">
                  Rule name
                </label>
                <input
                  id="rule-name"
                  type="text"
                  required
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="Surge in 500 server errors"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="rule-metric" className="block text-xs font-medium text-text-primary">
                    Metric
                  </label>
                  <select
                    id="rule-metric"
                    value={ruleMetric}
                    onChange={(e) => setRuleMetric(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
                  >
                    <option value="crash_free_pct">Crash-free users %</option>
                    <option value="api_failure_rate">API failure rate %</option>
                    <option value="p95_latency_ms">p95 latency (ms)</option>
                    <option value="anr_rate">ANR rate %</option>
                    <option value="fatal_24h">Fatal crashes (24h)</option>
                    <option value="open_complaints">Open complaints</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="rule-threshold" className="block text-xs font-medium text-text-primary">
                    Condition & threshold
                  </label>
                  <div className="flex gap-2">
                    <select
                      aria-label="Operator"
                      value={ruleOperator}
                      onChange={(e) => setRuleOperator(e.target.value as ">" | "<" | "==" | ">=")}
                      className="px-2 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
                    >
                      <option value="<">&lt;</option>
                      <option value=">">&gt;</option>
                      <option value=">=">&gt;=</option>
                      <option value="==">==</option>
                    </select>
                    <input
                      id="rule-threshold"
                      type="number"
                      step="0.1"
                      required
                      value={ruleThreshold}
                      onChange={(e) => setRuleThreshold(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="rule-window" className="block text-xs font-medium text-text-primary">
                    Evaluation window
                  </label>
                  <select
                    id="rule-window"
                    value={ruleWindow}
                    onChange={(e) => setRuleWindow(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
                  >
                    <option value={5}>5 minutes</option>
                    <option value={15}>15 minutes</option>
                    <option value={30}>30 minutes</option>
                    <option value={60}>60 minutes</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="rule-severity" className="block text-xs font-medium text-text-primary">
                    Severity
                  </label>
                  <select
                    id="rule-severity"
                    value={ruleSeverity}
                    onChange={(e) => setRuleSeverity(e.target.value as "FATAL" | "ERROR" | "WARN")}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
                  >
                    <option value="FATAL">FATAL</option>
                    <option value="ERROR">ERROR</option>
                    <option value="WARN">WARN</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowBuilder(false)}
                  className="px-3 py-1.5 text-xs font-medium rounded-xl border border-border bg-surface text-text-muted hover:text-text-primary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 text-xs font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
                >
                  {submitting ? "Saving..." : "Save rule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
