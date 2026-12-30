"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus, Trash2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/apiFetch";

interface BannerRecord {
  id: string;
  title: string;
  body: string;
  placement: string;
  enabled: boolean;
  tone: string;
  ctaText?: string;
}

export default function AnnouncementsPage() {
  const [items, setItems] = useState<BannerRecord[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    setError("");
    try {
      const res = await apiFetch<{ data: BannerRecord[] }>("/api/control/banners");
      setItems((res.data || []).filter((b) => b.placement === "popup_launch"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load announcements.");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const publish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/control/banners", {
        method: "POST",
        body: JSON.stringify({
          title,
          body,
          placement: "popup_launch",
          tone: "lime",
          badgeText: "NOTICE",
          ctaText: "Got it",
          dismissible: true,
          enabled: true,
          priority: 80,
        }),
      });
      toast.success("Launch announcement published");
      setTitle("");
      setBody("");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Publish failed");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await apiFetch(`/api/control/banners/${id}`, { method: "DELETE" });
      setItems((prev) => prev.filter((x) => x.id !== id));
      toast.success("Announcement removed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-[-0.03em]">
            Announcements
          </h1>
          <p className="text-sm text-text-muted mt-1">
            Quick launch popup notices backed by the secured <code className="font-mono text-xs">/api/control/banners</code> endpoint.
          </p>
        </div>
        <Link
          href="/control/banners"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
        >
          Open full banner studio <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl border border-danger/40 bg-danger/10 text-danger text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      <form onSubmit={publish} className="rounded-xl border border-border bg-surface p-6 space-y-4">
        <h2 className="font-display text-lg font-bold">New launch popup</h2>
        <div className="space-y-3">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Popup headline"
            className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm"
          />
          <textarea
            required
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Message shown when users open Creditbuddy"
            className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            {saving ? "Publishing..." : "Publish popup"}
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {!items.length ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-xs text-text-muted">
            No launch popups active.
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-border bg-surface p-5 flex items-start justify-between gap-4"
            >
              <div className="space-y-1">
                <h3 className="font-display text-sm font-bold">{item.title}</h3>
                <p className="text-xs text-text-muted">{item.body}</p>
              </div>
              <button
                onClick={() => remove(item.id)}
                aria-label="Delete announcement"
                className="p-2 rounded-lg border border-border text-text-muted hover:text-danger shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
