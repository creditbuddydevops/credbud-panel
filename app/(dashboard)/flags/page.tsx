"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/apiFetch";

interface FeatureFlag {
  key: string;
  description: string;
  type: "boolean" | "string" | "number" | "json";
  value: any;
  rolloutPercent: number;
  environments: ("production" | "staging" | "dev")[];
  updatedBy?: string;
  updatedAt?: string;
}

export default function FeatureFlagsPage() {
  const [flags, setFlags] = useState<FeatureFlag[]>([]);
  const [keyInput, setKeyInput] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<FeatureFlag["type"]>("boolean");
  const [rawValue, setRawValue] = useState("true");
  const [rolloutPercent, setRolloutPercent] = useState(100);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    setError("");
    try {
      const res = await apiFetch<{ data: FeatureFlag[] }>("/api/control/flags");
      setFlags(res.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load feature flags.");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createFlag = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      let parsedValue: any = rawValue;
      if (type === "boolean") parsedValue = rawValue === "true";
      else if (type === "number") parsedValue = Number(rawValue);
      else if (type === "json") parsedValue = JSON.parse(rawValue);

      await apiFetch("/api/control/flags", {
        method: "POST",
        body: JSON.stringify({
          key: keyInput.trim().toLowerCase(),
          description: description.trim(),
          type,
          value: parsedValue,
          rolloutPercent,
          environments: ["production"],
        }),
      });
      toast.success(`Flag '${keyInput}' saved`);
      setKeyInput("");
      setDescription("");
      setRawValue("true");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid flag payload");
    } finally {
      setSaving(false);
    }
  };

  const toggleBoolean = async (flag: FeatureFlag) => {
    if (flag.type !== "boolean") return;
    try {
      await apiFetch(`/api/control/flags/${flag.key}`, {
        method: "PATCH",
        body: JSON.stringify({ value: !flag.value }),
      });
      setFlags((prev) =>
        prev.map((f) => (f.key === flag.key ? { ...f, value: !f.value } : f))
      );
      toast.success(`${flag.key} set to ${!flag.value}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Toggle failed");
    }
  };

  const remove = async (key: string) => {
    try {
      await apiFetch(`/api/control/flags/${key}`, { method: "DELETE" });
      setFlags((prev) => prev.filter((f) => f.key !== key));
      toast.success(`Flag '${key}' deleted`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-[-0.03em]">
          Feature flags
        </h1>
        <p className="text-sm text-text-muted mt-1">
          Server-verified, audit-logged toggles synced to <code className="font-mono text-xs">feature_flags</code> on creditbuddy-main.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl border border-danger/40 bg-danger/10 text-danger text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      <form onSubmit={createFlag} className="rounded-xl border border-border bg-surface p-6 space-y-4">
        <h2 className="font-display text-lg font-bold">Create or update flag</h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Key</label>
            <input
              required
              pattern="[a-z0-9_-]+"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="instant_kyc_v2"
              className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs"
            />
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <label className="text-xs font-medium">Description</label>
            <input
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Controls rollout of updated KYC flow"
              className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as FeatureFlag["type"])}
              className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs"
            >
              <option value="boolean">boolean</option>
              <option value="string">string</option>
              <option value="number">number</option>
              <option value="json">json</option>
            </select>
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <label className="text-xs font-medium">Value</label>
            <input
              value={rawValue}
              onChange={(e) => setRawValue(e.target.value)}
              className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Rollout %</label>
            <input
              type="number"
              min={0}
              max={100}
              value={rolloutPercent}
              onChange={(e) => setRolloutPercent(Number(e.target.value) || 0)}
              className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              {saving ? "Saving..." : "Save flag"}
            </button>
          </div>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {flags.map((flag) => (
          <div
            key={flag.key}
            className="rounded-xl border border-border bg-surface p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold truncate">{flag.key}</span>
                {flag.type === "boolean" ? (
                  <button
                    onClick={() => toggleBoolean(flag)}
                    className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold border ${
                      flag.value
                        ? "bg-success/15 text-success border-success/30"
                        : "bg-surface-elevated text-text-muted border-border"
                    }`}
                  >
                    {flag.value ? "ON" : "OFF"}
                  </button>
                ) : (
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-surface-elevated border border-border">
                    {flag.type}
                  </span>
                )}
              </div>
              <p className="text-xs text-text-muted">{flag.description}</p>
              {flag.type !== "boolean" && (
                <pre className="p-2.5 rounded-lg bg-surface-elevated border border-border font-mono text-[11px] overflow-x-auto">
                  {typeof flag.value === "string" ? flag.value : JSON.stringify(flag.value)}
                </pre>
              )}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-border text-[11px] text-text-muted font-mono">
              <span>{flag.rolloutPercent}% rollout</span>
              <button
                onClick={() => remove(flag.key)}
                aria-label="Delete flag"
                className="text-text-muted hover:text-danger"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
