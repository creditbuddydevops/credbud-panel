"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, CheckCircle2, AlertTriangle, ArrowLeft, Loader2 } from "lucide-react";

interface StatusIncident {
  id: string;
  title: string;
  impact: string;
  status: string;
  components: string[];
  startedAt: string;
  resolvedAt: string | null;
  updates: Array<{ timestamp: string; status: string; message: string }>;
}

interface StatusResponse {
  maintenanceMode: boolean;
  incidents: StatusIncident[];
  updatedAt: string;
}

export default function PublicStatusPage() {
  const [data, setData] = useState<StatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    fetch("/api/public/status")
      .then(async (res) => {
        if (!res.ok) throw new Error("Unable to load status");
        const json = await res.json();
        setData(json.data);
      })
      .catch((err) => setErrorMsg(err instanceof Error ? err.message : "Status unavailable"))
      .finally(() => setLoading(false));
  }, []);

  const openIncidents = (data?.incidents || []).filter((i) => i.status !== "Resolved");
  const hasIssue = Boolean(data?.maintenanceMode || openIncidents.length > 0);

  return (
    <div className="min-h-screen bg-background text-text-primary p-6 md:p-12">
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold tracking-tight">Creditbuddy status</h1>
              <span className="text-xs text-text-muted">Live platform availability</span>
            </div>
          </div>

          <Link
            href="/"
            className="flex items-center gap-1.5 text-xs text-text-muted hover:text-text-primary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Admin console</span>
          </Link>
        </div>

        {loading ? (
          <div className="p-8 rounded-2xl border border-border bg-surface text-center text-xs text-text-muted">
            <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
            Checking service status...
          </div>
        ) : errorMsg ? (
          <div className="p-6 rounded-2xl border border-danger/30 bg-danger/10 text-xs text-danger">
            {errorMsg}
          </div>
        ) : (
          <>
            <div
              className={`p-6 rounded-2xl border flex items-center gap-4 ${
                hasIssue ? "border-warning/30 bg-warning/10" : "border-success/30 bg-success/10"
              }`}
            >
              {hasIssue ? (
                <AlertTriangle className="w-8 h-8 text-warning shrink-0" />
              ) : (
                <CheckCircle2 className="w-8 h-8 text-success shrink-0" />
              )}
              <div>
                <h2 className={`text-base font-bold ${hasIssue ? "text-warning" : "text-success"}`}>
                  {data?.maintenanceMode
                    ? "Scheduled maintenance in progress"
                    : openIncidents.length > 0
                    ? `${openIncidents.length} active incident(s)`
                    : "All core systems operational"}
                </h2>
                <p className="text-xs text-text-muted mt-0.5">
                  Last checked {data?.updatedAt ? new Date(data.updatedAt).toLocaleTimeString() : "just now"}.
                </p>
              </div>
            </div>

            <div className="p-6 rounded-2xl border border-border bg-surface space-y-4">
              <h3 className="text-sm font-semibold text-text-primary">Incident history</h3>
              {data?.incidents.length === 0 ? (
                <p className="text-xs text-text-muted">No incidents reported.</p>
              ) : (
                <div className="space-y-4 text-xs">
                  {data?.incidents.map((inc) => (
                    <div
                      key={inc.id}
                      className={`border-l-2 pl-4 space-y-1 ${
                        inc.status === "Resolved" ? "border-success" : "border-danger"
                      }`}
                    >
                      <span className="text-text-muted font-mono text-[10px]">
                        {inc.startedAt ? inc.startedAt.slice(0, 10) : "—"} &middot; {inc.status} &middot; {inc.impact}
                      </span>
                      <h4 className="font-semibold text-text-primary">{inc.title}</h4>
                      {inc.updates?.[0]?.message && (
                        <p className="text-text-muted">{inc.updates[0].message}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
