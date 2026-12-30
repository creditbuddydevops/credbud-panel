"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Siren, Plus, Clock, ExternalLink, ShieldCheck, AlertTriangle } from "lucide-react";
import { collection, onSnapshot, addDoc, updateDoc, doc } from "firebase/firestore";
import { db } from "@/lib/firebaseClient";
import { IncidentItem } from "@/types";
import { toast } from "sonner";

export default function IncidentsPage() {
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [impact, setImpact] = useState<"Critical" | "Major" | "Minor">("Major");
  const [component, setComponent] = useState("Auth & API Gateway");

  useEffect(() => {
    try {
      const unsub = onSnapshot(collection(db, "incidents"), (snap) => {
        const live: IncidentItem[] = [];
        snap.forEach((doc) => {
          live.push({ id: doc.id, ...doc.data() } as unknown as IncidentItem);
        });
        setIncidents(live);
      });
      return () => unsub();
    } catch {
      // Graceful
    }
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    try {
      await addDoc(collection(db, "incidents"), {
        title: title.trim(),
        impact,
        status: "Investigating",
        components: [component],
        startedAt: new Date().toISOString(),
        updates: [
          {
            timestamp: new Date().toISOString(),
            message: "Engineers investigating elevated errors.",
            status: "Investigating",
          },
        ],
      });
      toast.success("Incident declared and published to public status page");
      setShowCreate(false);
      setTitle("");
    } catch (err: any) {
      toast.error(`Failed to create incident: ${err.message}`);
    }
  };



  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Incident Management & Postmortems
          </h1>
          <p className="text-xs text-text-muted mt-1">
            Real-time incident response coordination and public status communication
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/status"
            target="_blank"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-border bg-surface hover:bg-surface-elevated text-text-primary transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Public Status Page</span>
          </Link>
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-danger hover:bg-danger/90 text-white transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Declare Incident</span>
          </button>
        </div>
      </div>

      {/* Incident List */}
      <div className="space-y-4">
        {incidents.map((inc) => (
          <div
            key={inc.id}
            className="p-5 rounded-2xl border border-border bg-surface shadow-sm space-y-4"
          >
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
              <div className="flex items-center gap-2 text-xs text-text-muted">
                <span className="font-mono bg-surface-elevated px-2 py-0.5 rounded border border-border">
                  Impact: {inc.impact}
                </span>
                <span>Components: {inc.components.join(", ")}</span>
              </div>
            </div>

            {/* Updates Timeline */}
            <div className="space-y-2 border-t border-border pt-3">
              {inc.updates.map((up, i) => (
                <div
                  key={i}
                  className="flex items-start gap-3 text-xs p-2.5 rounded-xl bg-surface-elevated border border-border"
                >
                  <span className="font-mono text-text-muted shrink-0">
                    {up.timestamp.slice(11, 19)}
                  </span>
                  <span className="font-bold text-primary shrink-0 uppercase text-[10px]">
                    {up.status}:
                  </span>
                  <span className="text-text-primary">{up.message}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Declare Incident Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-surface shadow-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-text-primary">
              Declare New Production Incident
            </h3>

            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-primary">Incident Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Intermittent Gateway 504 Timeouts on Checkout"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-text-primary">Impact Severity</label>
                  <select
                    value={impact}
                    onChange={(e) => setImpact(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
                  >
                    <option value="Critical">Critical (Outage)</option>
                    <option value="Major">Major (Degraded)</option>
                    <option value="Minor">Minor (Partial)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-text-primary">Affected Component</label>
                  <select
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
                  className="px-4 py-1.5 text-xs font-semibold rounded-xl bg-danger text-white hover:bg-danger/90"
                >
                  Broadcast Incident
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
