"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Plus, ExternalLink, Loader2, RefreshCw, CheckCircle2 } from "lucide-react";
import { apiFetch } from "@/lib/apiFetch";
import { IncidentItem } from "@/types";
import { toast } from "sonner";

export default function IncidentsPage() {
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [impact, setImpact] = useState<"Critical" | "Major" | "Minor">("Major");
  const [component, setComponent] = useState("Auth Service");
  const [initialMessage, setInitialMessage] = useState("");

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await apiFetch<{ data: IncidentItem[] }>("/api/ops/incidents");
      setIncidents(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load incidents");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setSubmitting(true);
    try {
      const res = await apiFetch<{ data: IncidentItem }>("/api/ops/incidents", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          impact,
          component,
          message: initialMessage.trim() || undefined,
        }),
      });
      setIncidents((prev) => [res.data, ...prev]);
      toast.success("Incident declared and published to status page");
      setShowCreate(false);
      setTitle("");
      setInitialMessage("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to declare incident");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusUpdate = async (inc: IncidentItem, status: IncidentItem["status"], message: string) => {
    setBusyId(inc.id);
    try {
      const res = await apiFetch<{ data: IncidentItem }>("/api/ops/incidents", {
        method: "PATCH",
        body: JSON.stringify({ id: inc.id, status, message }),
      });
      setIncidents((prev) => prev.map((item) => (item.id === inc.id ? res.data : item)));
      toast.success(`Incident marked ${status}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update incident");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Incident management & postmortems
          </h1>
          <p className="text-xs text-text-muted mt-1">
            Coordinate outages and publish updates to the public status page
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadIncidents}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-border bg-surface hover:bg-surface-elevated text-text-primary transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <Link
            href="/status"
            target="_blank"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-border bg-surface hover:bg-surface-elevated text-text-primary transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Public status page</span>
          </Link>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-danger hover:bg-danger/90 text-white transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Declare incident</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl border border-danger/30 bg-danger/10 text-xs text-danger">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="p-8 rounded-2xl border border-border bg-surface text-center text-xs text-text-muted">
          <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
          Loading incidents...
        </div>
      ) : incidents.length === 0 ? (
        <div className="p-8 rounded-2xl border border-border bg-surface text-center space-y-2">
          <CheckCircle2 className="w-6 h-6 text-success mx-auto" />
          <p className="text-sm font-semibold text-text-primary">No recorded incidents</p>
          <p className="text-xs text-text-muted">All services have no open or historical incidents yet.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {incidents.map((inc) => (
            <div key={inc.id} className="p-5 rounded-2xl border border-border bg-surface space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                      inc.status === "Resolved"
                        ? "bg-success/15 text-success border-success/30"
                        : "bg-danger/15 text-danger border-danger/30"
                    }`}
                  >
                    {inc.status}
                  </span>
                  <h3 className="text-sm font-bold text-text-primary">{inc.title}</h3>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
                  <span className="font-mono bg-surface-elevated px-2 py-0.5 rounded border border-border">
                    Impact: {inc.impact}
                  </span>
                  <span>{(inc.components || []).join(", ")}</span>
                  {inc.status !== "Resolved" && (
                    <button
                      type="button"
                      disabled={busyId === inc.id}
                      onClick={() =>
                        handleStatusUpdate(
                          inc,
                          "Resolved",
                          "Issue mitigated and normal service restored."
                        )
                      }
                      className="px-2.5 py-1 rounded-lg border border-success/40 bg-success/10 text-success font-semibold hover:bg-success/20 transition-colors disabled:opacity-50"
                    >
                      Mark resolved
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2 border-t border-border pt-3">
                {(inc.updates || []).map((up, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-3 text-xs p-2.5 rounded-xl bg-surface-elevated border border-border"
                  >
                    <span className="font-mono text-text-muted shrink-0">
                      {String(up.timestamp || "").slice(11, 19) || "—"}
                    </span>
                    <span className="font-bold text-text-primary shrink-0 text-[10px] font-mono">
                      {up.status}:
                    </span>
                    <span className="text-text-primary">{up.message}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-surface p-6 space-y-4">
            <h3 className="text-base font-bold text-text-primary">Declare production incident</h3>

            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="inc-title" className="block text-xs font-medium text-text-primary">
                  Incident title
                </label>
                <input
                  id="inc-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Intermittent 504 timeouts on API gateway"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="inc-impact" className="block text-xs font-medium text-text-primary">
                    Impact severity
                  </label>
                  <select
                    id="inc-impact"
                    value={impact}
                    onChange={(e) => setImpact(e.target.value as "Critical" | "Major" | "Minor")}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
                  >
                    <option value="Critical">Critical (outage)</option>
                    <option value="Major">Major (degraded)</option>
                    <option value="Minor">Minor (partial)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="inc-component" className="block text-xs font-medium text-text-primary">
                    Affected component
                  </label>
                  <select
                    id="inc-component"
                    value={component}
                    onChange={(e) => setComponent(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
                  >
                    <option value="Auth Service">Auth Service</option>
                    <option value="Payment Gateway">Payment Gateway</option>
                    <option value="Credit Bureau Switch">Credit Bureau Switch</option>
                    <option value="Push Notifications">Push Notifications</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="inc-message" className="block text-xs font-medium text-text-primary">
                  Initial update note
                </label>
                <textarea
                  id="inc-message"
                  rows={2}
                  value={initialMessage}
                  onChange={(e) => setInitialMessage(e.target.value)}
                  placeholder="Investigating elevated error rates on this component."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-3 py-1.5 text-xs font-medium rounded-xl border border-border bg-surface text-text-muted hover:text-text-primary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 text-xs font-semibold rounded-xl bg-danger text-white hover:bg-danger/90 disabled:opacity-50"
                >
                  {submitting ? "Publishing..." : "Publish incident"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
