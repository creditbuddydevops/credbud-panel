"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Save, Download, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/apiFetch";
import { DEFAULT_BORROW_CONFIG, type BorrowConfig } from "@/lib/controlDefaults";

interface WaitlistRow {
  id: string;
  userId: string;
  email?: string;
  phone?: string;
  productType: string;
  status: "waiting" | "invited" | "approved" | "rejected";
  createdAt: string;
  adminNote?: string;
}

type ProductKey = "one_day" | "personal" | "emergency";

const PRODUCT_META: Record<ProductKey, { label: string; dot: string }> = {
  one_day: { label: "One Day Cash", dot: "bg-brand-lime" },
  personal: { label: "Personal Cash", dot: "bg-brand-lavender" },
  emergency: { label: "Emergency Medical", dot: "bg-danger" },
};

function safeCsvCell(value: unknown): string {
  const s = String(value ?? "");
  const guarded = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${guarded.replace(/"/g, '""')}"`;
}

export default function BorrowControlPage() {
  const [config, setConfig] = useState<BorrowConfig>(DEFAULT_BORROW_CONFIG);
  const [waitlist, setWaitlist] = useState<WaitlistRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    setError("");
    try {
      const [cfgRes, wlRes] = await Promise.all([
        apiFetch<{ data: BorrowConfig }>("/api/control/config?scope=borrow"),
        apiFetch<{ data: WaitlistRow[] }>("/api/control/waitlist"),
      ]);
      setConfig({
        ...DEFAULT_BORROW_CONFIG,
        ...cfgRes.data,
        products: {
          one_day: { ...DEFAULT_BORROW_CONFIG.products.one_day, ...(cfgRes.data?.products?.one_day || {}) },
          personal: { ...DEFAULT_BORROW_CONFIG.products.personal, ...(cfgRes.data?.products?.personal || {}) },
          emergency: { ...DEFAULT_BORROW_CONFIG.products.emergency, ...(cfgRes.data?.products?.emergency || {}) },
        },
      });
      setWaitlist(wlRes.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load borrow controls.");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateProduct = (
    key: ProductKey,
    patch: Partial<BorrowConfig["products"]["one_day"]>
  ) => {
    setConfig((prev) => ({
      ...prev,
      products: {
        ...prev.products,
        [key]: { ...prev.products[key], ...patch },
      },
    }));
  };

  const saveConfig = async () => {
    setSaving(true);
    try {
      await apiFetch("/api/control/config?scope=borrow", {
        method: "PUT",
        body: JSON.stringify(config),
      });
      toast.success("Borrow settings synced to Android app");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const updateWaitlistStatus = async (id: string, status: WaitlistRow["status"]) => {
    try {
      await apiFetch("/api/control/waitlist", {
        method: "PATCH",
        body: JSON.stringify({ id, status }),
      });
      setWaitlist((prev) => prev.map((w) => (w.id === id ? { ...w, status } : w)));
      toast.success(`Waitlist entry marked ${status}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    }
  };

  const exportCsv = () => {
    const header = ["id", "userId", "email", "phone", "productType", "status", "createdAt"];
    const rows = waitlist.map((w) =>
      [w.id, w.userId, w.email || "", w.phone || "", w.productType, w.status, w.createdAt]
        .map(safeCsvCell)
        .join(",")
    );
    const blob = new Blob([[header.join(","), ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `creditbuddy-waitlist-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-[-0.03em]">
            Borrow{" "}
            <span className="font-serif italic font-normal text-brand-lavender">
              controls
            </span>
          </h1>
          <p className="text-sm text-text-muted mt-1">
            Flip products from Coming Soon to Live, tune APR/limits/KFS text, and manage the waitlist.
          </p>
        </div>

        <button
          onClick={saveConfig}
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {saving ? "Saving..." : "Publish borrow config"}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl border border-danger/40 bg-danger/10 text-danger text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      {/* Global notice */}
      <div className="rounded-xl border border-border bg-surface p-6 space-y-3">
        <div className="flex items-center justify-between gap-4">
          <label className="text-xs font-semibold">Global disbursal disclosure</label>
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={config.globalWaitlistEnabled}
              onChange={(e) => setConfig({ ...config, globalWaitlistEnabled: e.target.checked })}
            />
            Allow priority waitlist signups
          </label>
        </div>
        <input
          value={config.disbursalNotice}
          onChange={(e) => setConfig({ ...config, disbursalNotice: e.target.value })}
          className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
        />
      </div>

      {/* Product editors */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {(["one_day", "personal", "emergency"] as ProductKey[]).map((key) => {
          const p = config.products[key];
          const meta = PRODUCT_META[key];
          return (
            <div key={key} className="rounded-xl border border-border bg-surface p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`h-3 w-3 rounded-full ${meta.dot}`} />
                  <h2 className="font-display text-base font-bold">{meta.label}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => updateProduct(key, { comingSoon: !p.comingSoon })}
                  className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold border ${
                    !p.comingSoon
                      ? "bg-success/15 text-success border-success/30"
                      : "bg-warning/15 text-warning border-warning/30"
                  }`}
                >
                  {p.comingSoon ? "Coming soon" : "Live"}
                </button>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-text-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={p.enabled}
                  onChange={(e) => updateProduct(key, { enabled: e.target.checked })}
                />
                Visible in app
              </label>

              <div className="space-y-3 text-xs">
                <div className="space-y-1">
                  <label className="font-medium">Display title</label>
                  <input
                    value={p.displayName}
                    onChange={(e) => updateProduct(key, { displayName: e.target.value })}
                    className="w-full rounded-lg border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium">Coming soon message</label>
                  <input
                    value={p.comingSoonNote}
                    onChange={(e) => updateProduct(key, { comingSoonNote: e.target.value })}
                    className="w-full rounded-lg border border-border bg-surface-elevated px-3 py-2 text-xs focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-medium">Min (INR)</label>
                    <input
                      type="number"
                      min={0}
                      value={p.minAmount}
                      onChange={(e) => updateProduct(key, { minAmount: Number(e.target.value) || 0 })}
                      className="w-full font-mono rounded-lg border border-border bg-surface-elevated px-3 py-2 focus:border-primary focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium">Max (INR)</label>
                    <input
                      type="number"
                      min={0}
                      value={p.maxAmount}
                      onChange={(e) => updateProduct(key, { maxAmount: Number(e.target.value) || 0 })}
                      className="w-full font-mono rounded-lg border border-border bg-surface-elevated px-3 py-2 focus:border-primary focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium">APR %</label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      max={60}
                      value={p.aprPercent}
                      onChange={(e) => updateProduct(key, { aprPercent: Number(e.target.value) || 0 })}
                      className="w-full font-mono rounded-lg border border-border bg-surface-elevated px-3 py-2 focus:border-primary focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium">Fee %</label>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={15}
                      value={p.processingFeePercent}
                      onChange={(e) =>
                        updateProduct(key, { processingFeePercent: Number(e.target.value) || 0 })
                      }
                      className="w-full font-mono rounded-lg border border-border bg-surface-elevated px-3 py-2 focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="font-medium">Tenures (days, comma-separated)</label>
                  <input
                    value={p.tenuresDays.join(", ")}
                    onChange={(e) => {
                      const nums = e.target.value
                        .split(",")
                        .map((s) => Number(s.trim()))
                        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 730);
                      if (nums.length > 0) updateProduct(key, { tenuresDays: nums });
                    }}
                    className="w-full font-mono rounded-lg border border-border bg-surface-elevated px-3 py-2 focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium">NBFC partner name</label>
                  <input
                    value={p.nbfcPartner}
                    onChange={(e) => updateProduct(key, { nbfcPartner: e.target.value })}
                    className="w-full rounded-lg border border-border bg-surface-elevated px-3 py-2 focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium">KFS summary terms</label>
                  <textarea
                    rows={2}
                    value={p.kfsTerms}
                    onChange={(e) => updateProduct(key, { kfsTerms: e.target.value })}
                    className="w-full rounded-lg border border-border bg-surface-elevated px-3 py-2 focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Priority Waitlist */}
      <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold">Priority waitlist ({waitlist.length})</h2>
            <p className="text-xs text-text-muted">Submitted directly from the Borrow screen</p>
          </div>
          <button
            onClick={exportCsv}
            disabled={!waitlist.length}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-surface-elevated text-xs font-semibold disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>

        {!waitlist.length ? (
          <p className="text-xs text-text-muted p-4 rounded-xl bg-surface-elevated border border-border">
            No waitlist signups yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-text-muted">
                  <th className="py-2.5 px-3">User</th>
                  <th className="py-2.5 px-3">Line</th>
                  <th className="py-2.5 px-3">Contact</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {waitlist.map((w) => (
                  <tr key={w.id}>
                    <td className="py-2.5 px-3 font-mono">
                      <Link href={`/users/${w.userId}`} className="text-accent hover:underline">
                        {w.userId.slice(0, 12)}…
                      </Link>
                    </td>
                    <td className="py-2.5 px-3 font-mono">{w.productType}</td>
                    <td className="py-2.5 px-3 text-text-muted">{w.email || w.phone || "—"}</td>
                    <td className="py-2.5 px-3">
                      <select
                        value={w.status}
                        onChange={(e) =>
                          updateWaitlistStatus(w.id, e.target.value as WaitlistRow["status"])
                        }
                        className="rounded-lg border border-border bg-surface-elevated px-2 py-1 text-xs font-mono"
                      >
                        <option value="waiting">waiting</option>
                        <option value="invited">invited</option>
                        <option value="approved">approved</option>
                        <option value="rejected">rejected</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
