"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Send, Trash2, AlertCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/apiFetch";
import { formatRelativeTime } from "@/lib/utils";

interface Complaint {
  id: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  category: string;
  subject: string;
  description: string;
  status: "open" | "in_progress" | "resolved" | "closed";
  priority: "low" | "normal" | "high" | "urgent";
  adminReply?: string;
  repliedAt?: string;
  createdAt: string;
}

const STATUS_TABS = ["all", "open", "in_progress", "resolved", "closed"] as const;

export default function ComplaintsControlPage() {
  const [items, setItems] = useState<Complaint[]>([]);
  const [statusTab, setStatusTab] = useState<(typeof STATUS_TABS)[number]>("all");
  const [selected, setSelected] = useState<Complaint | null>(null);
  const [replyText, setReplyText] = useState("");
  const [nextStatus, setNextStatus] = useState<Complaint["status"]>("in_progress");
  const [nextPriority, setNextPriority] = useState<Complaint["priority"]>("normal");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = async (tab = statusTab) => {
    setError("");
    try {
      const res = await apiFetch<{ data: Complaint[] }>(
        `/api/control/complaints?status=${encodeURIComponent(tab)}`
      );
      setItems(res.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load complaints.");
    }
  };

  useEffect(() => {
    load(statusTab);
  }, [statusTab]);

  const selectItem = (item: Complaint) => {
    setSelected(item);
    setReplyText(item.adminReply || "");
    setNextStatus(item.status);
    setNextPriority(item.priority || "normal");
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ data: Complaint }>(
        `/api/control/complaints/${selected.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: nextStatus,
            priority: nextPriority,
            adminReply: replyText.trim() || undefined,
          }),
        }
      );
      setSelected(res.data);
      setItems((prev) => prev.map((c) => (c.id === selected.id ? res.data : c)));
      toast.success("Reply saved — visible live inside user's Profile");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update ticket");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await apiFetch(`/api/control/complaints/${id}`, { method: "DELETE" });
      setItems((prev) => prev.filter((c) => c.id !== id));
      if (selected?.id === id) setSelected(null);
      toast.success("Ticket deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-[-0.03em]">
            Complaints{" "}
            <span className="font-serif italic font-normal text-brand-lavender">
              inbox
            </span>
          </h1>
          <p className="text-sm text-text-muted mt-1">
            Review in-app tickets from Creditbuddy users and reply directly to their Profile screen.
          </p>
        </div>

        <button
          onClick={() => load(statusTab)}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-border bg-surface text-xs font-semibold"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl border border-danger/40 bg-danger/10 text-danger text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      {/* Status Tabs */}
      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setStatusTab(tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors ${
              statusTab === tab
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-surface text-text-muted border-border hover:text-text-primary"
            }`}
          >
            {tab.replace("_", " ")}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* List */}
        <div className="lg:col-span-5 space-y-2.5">
          {!items.length ? (
            <div className="rounded-xl border border-border bg-surface p-6 text-xs text-text-muted">
              No tickets in this queue.
            </div>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                onClick={() => selectItem(item)}
                className={`w-full text-left rounded-xl border p-4 space-y-1.5 transition-colors ${
                  selected?.id === item.id
                    ? "border-primary bg-surface-elevated"
                    : "border-border bg-surface hover:bg-surface-elevated"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-surface border border-border text-text-muted">
                    {item.category}
                  </span>
                  <span className="font-mono text-[10px] text-text-muted">
                    {formatRelativeTime(item.createdAt)}
                  </span>
                </div>
                <p className="font-display text-sm font-bold truncate">{item.subject}</p>
                <div className="flex items-center justify-between text-[11px] text-text-muted">
                  <span className="truncate">{item.userEmail || item.userId.slice(0, 10)}</span>
                  <span
                    className={`font-mono font-semibold ${
                      item.status === "open"
                        ? "text-danger"
                        : item.status === "resolved"
                        ? "text-success"
                        : "text-warning"
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Detail & Reply */}
        <div className="lg:col-span-7">
          {!selected ? (
            <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-text-muted">
              Select a complaint on the left to inspect details and send a reply.
            </div>
          ) : (
            <form
              onSubmit={handleReply}
              className="rounded-xl border border-border bg-surface p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="font-mono text-[11px] text-text-muted">
                    {selected.category} &bull; {selected.id}
                  </span>
                  <h2 className="font-display text-xl font-bold mt-0.5">{selected.subject}</h2>
                  <p className="text-xs text-text-muted mt-1">
                    From{" "}
                    <Link
                      href={`/users/${selected.userId}`}
                      className="text-accent font-mono hover:underline"
                    >
                      {selected.userEmail || selected.userId}
                    </Link>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => remove(selected.id)}
                  aria-label="Delete ticket"
                  className="p-2 rounded-lg border border-border text-text-muted hover:text-danger"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl bg-surface-elevated border border-border p-4 text-sm leading-relaxed whitespace-pre-wrap">
                {selected.description}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Status</label>
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as Complaint["status"])}
                    className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs font-mono"
                  >
                    <option value="open">open</option>
                    <option value="in_progress">in_progress</option>
                    <option value="resolved">resolved</option>
                    <option value="closed">closed</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Priority</label>
                  <select
                    value={nextPriority}
                    onChange={(e) => setNextPriority(e.target.value as Complaint["priority"])}
                    className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs font-mono"
                  >
                    <option value="low">low</option>
                    <option value="normal">normal</option>
                    <option value="high">high</option>
                    <option value="urgent">urgent</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium">Reply shown to user in app</label>
                <textarea
                  rows={4}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a clear resolution message..."
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {saving ? "Sending..." : "Save update & reply"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
