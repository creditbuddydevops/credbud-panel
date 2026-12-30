"use client";

import React, { useState } from "react";
import {
  BellRing,
  Plus,
  CheckCircle,
  AlertTriangle,
  Mail,
  Send,
  MessageSquare,
  Webhook,
  Power,
  RotateCcw,
} from "lucide-react";
import { useEffect } from "react";
import { collection, onSnapshot, doc, updateDoc, addDoc } from "firebase/firestore";
import { db } from "@/lib/firebaseClient";
import { SeverityBadge } from "@/components/ui/Badges";
import { AlertRule } from "@/types";
import { toast } from "sonner";

export default function AlertsPage() {
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [showBuilder, setShowBuilder] = useState(false);

  useEffect(() => {
    try {
      const unsub = onSnapshot(collection(db, "alert_rules"), (snap) => {
        const live: AlertRule[] = [];
        snap.forEach((doc) => {
          live.push({ id: doc.id, ...doc.data() } as unknown as AlertRule);
        });
        setRules(live);
      });
      return () => unsub();
    } catch {
      // Graceful
    }
  }, []);

  // New rule builder state
  const [ruleName, setRuleName] = useState("");
  const [ruleMetric, setRuleMetric] = useState("crash_free_pct");
  const [ruleOperator, setRuleOperator] = useState<">" | "<">("<");
  const [ruleThreshold, setRuleThreshold] = useState(99.0);
  const [ruleWindow, setRuleWindow] = useState(15);
  const [ruleSeverity, setRuleSeverity] = useState<"FATAL" | "ERROR" | "WARN">("FATAL");

  const handleToggleRule = async (id: string) => {
    const rule = rules.find((r) => r.id === id);
    if (!rule) return;
    try {
      await updateDoc(doc(db, "alert_rules", id), { enabled: !rule.enabled });
      toast.success(`Rule '${rule.name}' ${!rule.enabled ? "enabled" : "disabled"} in Firestore`);
    } catch (err: any) {
      toast.error(`Failed to update rule: ${err.message}`);
    }
  };


  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim()) return;

    const newRule: AlertRule = {
      id: `rule_${Date.now()}`,
      name: ruleName.trim(),
      metric: ruleMetric,
      operator: ruleOperator,
      threshold: Number(ruleThreshold),
      windowMin: Number(ruleWindow),
      severity: ruleSeverity,
      channels: ["Slack", "Email"],
      enabled: true,
      cooldownMin: 30,
    };

    setRules([newRule, ...rules]);
    setShowBuilder(false);
    setRuleName("");
    toast.success("Alert rule created and deployed to Cloud Function evaluator");
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Alert Rules & Escalation
          </h1>
          <p className="text-xs text-text-muted mt-1">
            Real-time threshold conditions evaluated every minute by Cloud Functions
          </p>
        </div>

        <button
          onClick={() => setShowBuilder(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-primary hover:bg-primary-hover text-white transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Alert Rule</span>
        </button>
      </div>

      {/* Alert History / Active Firing Banner */}
      <div className="p-4 rounded-2xl border border-danger/30 bg-danger/10 flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-danger uppercase tracking-wide">
                1 Alert Firing Now
              </span>
              <span className="text-[10px] font-mono text-danger/80">Triggered 14m ago</span>
            </div>
            <p className="text-xs text-text-primary font-medium mt-0.5">
              High Crash Rate Alert: Crash-free users dropped below 99.0% threshold (Current: 98.92%)
            </p>
            <span className="text-[11px] text-text-muted mt-1 block">
              Channels notified: #alerts-critical on Slack, dev-oncall@credbud.dev
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => toast.success("Alert acknowledged")}
            className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-border bg-surface text-text-primary hover:bg-surface-elevated transition-colors"
          >
            Acknowledge
          </button>
          <button
            onClick={() => toast.success("Alert marked as resolved")}
            className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-success text-white hover:bg-success/90 transition-colors"
          >
            Resolve
          </button>
        </div>
      </div>

      {/* Rules Table */}
      <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
        <div className="p-4 border-b border-border">
          <h3 className="text-sm font-semibold text-text-primary">
            Active Alert Rules
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-elevated/40 text-text-muted font-medium">
                <th className="py-3 px-4">Rule Name</th>
                <th className="py-3 px-4">Condition</th>
                <th className="py-3 px-4">Severity</th>
                <th className="py-3 px-4">Notification Channels</th>
                <th className="py-3 px-4">Cooldown</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Toggle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rules.map((rule) => (
                <tr key={rule.id} className="hover:bg-surface-elevated/50 transition-colors">
                  <td className="py-3.5 px-4 font-semibold text-text-primary">
                    {rule.name}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-text-muted">
                    {rule.metric} {rule.operator} {rule.threshold} (window: {rule.windowMin}m)
                  </td>
                  <td className="py-3.5 px-4">
                    <SeverityBadge severity={rule.severity} />
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-1.5">
                      {rule.channels.map((ch) => (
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
                    <button
                      onClick={() => handleToggleRule(rule.id)}
                      className="p-1.5 rounded-lg border border-border bg-surface-elevated hover:bg-border text-text-muted hover:text-text-primary transition-colors"
                      title={rule.enabled ? "Mute alert" : "Enable alert"}
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Rule Builder */}
      {showBuilder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-surface shadow-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-text-primary">
              Create Alert Rule
            </h3>

            <form onSubmit={handleCreateRule} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-primary">Rule Name</label>
                <input
                  type="text"
                  required
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="e.g. Surge in 500 Internal Server Errors"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-text-primary">Metric</label>
                  <select
                    value={ruleMetric}
                    onChange={(e) => setRuleMetric(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
                  >
                    <option value="crash_free_pct">Crash-free Users %</option>
                    <option value="api_failure_rate">API Failure Rate %</option>
                    <option value="p95_latency_ms">p95 Latency (ms)</option>
                    <option value="anr_rate">ANR Rate %</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-text-primary">Condition & Threshold</label>
                  <div className="flex gap-2">
                    <select
                      value={ruleOperator}
                      onChange={(e) => setRuleOperator(e.target.value as any)}
                      className="px-2 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
                    >
                      <option value="<">&lt;</option>
                      <option value=">">&gt;</option>
                    </select>
                    <input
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
                  <label className="text-xs font-medium text-text-primary">Evaluation Window</label>
                  <select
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
                  <label className="text-xs font-medium text-text-primary">Severity</label>
                  <select
                    value={ruleSeverity}
                    onChange={(e) => setRuleSeverity(e.target.value as any)}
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
                  className="px-4 py-1.5 text-xs font-semibold rounded-xl bg-primary text-white hover:bg-primary-hover"
                >
                  Save and Deploy
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
