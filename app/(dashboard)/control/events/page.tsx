"use client";

import React, { useEffect, useState } from "react";
import {
  Palette,
  Save,
  Plus,
  Trash2,
  Power,
  Smartphone,
  Check,
  AlertCircle,
  Image as ImageIcon,
} from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/apiFetch";
import {
  DEFAULT_APP_CONFIG,
  FESTIVAL_PRESETS,
  type AppConfig,
} from "@/lib/controlDefaults";
import { MediaPickerModal } from "@/components/media/MediaPickerModal";

interface FestivalRow {
  id: string;
  name: string;
  slug: string;
  preset: string;
  enabled: boolean;
  priority: number;
  startAt: string;
  endAt: string;
  accentHex: string;
  secondaryHex: string;
  bannerBgHex: string;
  bannerTextHex: string;
  greetingTitle: string;
  greetingSubtitle: string;
  badgeLabel: string;
  ctaText: string;
  ctaRoute: string;
  walletTag: string;
  heroImageUrl?: string;
  walletArtUrl?: string;
}

const EMPTY_FESTIVAL: Omit<FestivalRow, "id"> = {
  name: "",
  slug: "",
  preset: "custom",
  enabled: true,
  priority: 50,
  startAt: new Date().toISOString().slice(0, 10),
  endAt: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
  accentHex: "#D8FF54",
  secondaryHex: "#C575F8",
  bannerBgHex: "#181818",
  bannerTextHex: "#FFFFFF",
  greetingTitle: "",
  greetingSubtitle: "",
  badgeLabel: "EVENT",
  ctaText: "Explore",
  ctaRoute: "earn",
  walletTag: "SPECIAL",
  heroImageUrl: "",
  walletArtUrl: "",
};

export default function EventsControlPage() {
  const [config, setConfig] = useState<AppConfig>(DEFAULT_APP_CONFIG);
  const [festivals, setFestivals] = useState<FestivalRow[]>([]);
  const [draft, setDraft] = useState<Omit<FestivalRow, "id">>(EMPTY_FESTIVAL);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [savingFestival, setSavingFestival] = useState(false);
  const [error, setError] = useState("");
  const [pickerField, setPickerField] = useState<"heroImageUrl" | "walletArtUrl" | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setError("");
    try {
      const [cfgRes, festRes] = await Promise.all([
        apiFetch<{ data: AppConfig }>("/api/control/config?scope=app"),
        apiFetch<{ data: FestivalRow[] }>("/api/control/festivals"),
      ]);
      setConfig({ ...DEFAULT_APP_CONFIG, ...cfgRes.data });
      setFestivals(festRes.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load UI & festival controls.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const saveGlobalConfig = async () => {
    setSavingConfig(true);
    try {
      await apiFetch("/api/control/config?scope=app", {
        method: "PUT",
        body: JSON.stringify(config),
      });
      toast.success("Global app configuration saved to creditbuddy-main");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save global config");
    } finally {
      setSavingConfig(false);
    }
  };

  const applyPreset = (presetSlug: string) => {
    const preset = FESTIVAL_PRESETS.find((p) => p.slug === presetSlug);
    if (!preset) return;
    setEditingId(null);
    setDraft({
      ...EMPTY_FESTIVAL,
      ...preset,
      enabled: true,
      startAt: new Date().toISOString().slice(0, 10),
      endAt: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
    });
  };

  const saveFestival = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFestival(true);
    try {
      if (editingId) {
        await apiFetch(`/api/control/festivals/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(draft),
        });
        toast.success("Festival theme updated");
      } else {
        await apiFetch("/api/control/festivals", {
          method: "POST",
          body: JSON.stringify(draft),
        });
        toast.success("Festival theme created");
      }
      setDraft(EMPTY_FESTIVAL);
      setEditingId(null);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save festival");
    } finally {
      setSavingFestival(false);
    }
  };

  const toggleFestival = async (item: FestivalRow) => {
    try {
      await apiFetch(`/api/control/festivals/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: !item.enabled }),
      });
      setFestivals((prev) =>
        prev.map((f) => (f.id === item.id ? { ...f, enabled: !item.enabled } : f))
      );
      toast.success(!item.enabled ? `${item.name} enabled live` : `${item.name} paused`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    }
  };

  const deleteFestival = async (id: string) => {
    try {
      await apiFetch(`/api/control/festivals/${id}`, { method: "DELETE" });
      setFestivals((prev) => prev.filter((f) => f.id !== id));
      toast.success("Festival theme deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const activePreview =
    draft.greetingTitle
      ? draft
      : festivals.find((f) => f.enabled) || EMPTY_FESTIVAL;

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-[-0.03em]">
            UI &amp;{" "}
            <span className="font-serif italic font-normal text-brand-lavender">
              festivals
            </span>
          </h1>
          <p className="text-sm text-text-muted mt-1">
            Schedule event themes, control wallet card copy, maintenance mode, and force updates.
          </p>
        </div>

        <button
          onClick={saveGlobalConfig}
          disabled={savingConfig || loading}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 active:scale-[0.97] transition-all disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {savingConfig ? "Saving..." : "Save app config"}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl border border-danger/40 bg-danger/10 text-danger text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      {/* Global Config + Phone Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          {/* App gates & wallet copy */}
          <div className="rounded-xl border border-border bg-surface p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold">Global app controls</h2>
                <p className="text-xs text-text-muted">Applies immediately to active Android sessions</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setConfig((c) => ({ ...c, maintenanceMode: !c.maintenanceMode }))
                }
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  config.maintenanceMode
                    ? "bg-danger text-white border-danger"
                    : "bg-surface-elevated text-text-primary border-border"
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                {config.maintenanceMode ? "Maintenance ON" : "Maintenance OFF"}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Maintenance title</label>
                <input
                  value={config.maintenanceTitle}
                  onChange={(e) => setConfig({ ...config, maintenanceTitle: e.target.value })}
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Estimated return (optional)</label>
                <input
                  value={config.maintenanceEta}
                  onChange={(e) => setConfig({ ...config, maintenanceEta: e.target.value })}
                  placeholder="e.g. Back by 8:00 PM IST"
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-medium">Maintenance message</label>
                <textarea
                  rows={2}
                  value={config.maintenanceMessage}
                  onChange={(e) => setConfig({ ...config, maintenanceMessage: e.target.value })}
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium">Minimum app version code</label>
                <input
                  type="number"
                  min={1}
                  value={config.minAppVersionCode}
                  onChange={(e) =>
                    setConfig({ ...config, minAppVersionCode: Number(e.target.value) || 1 })
                  }
                  className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Latest version name</label>
                <input
                  value={config.latestAppVersionName}
                  onChange={(e) => setConfig({ ...config, latestAppVersionName: e.target.value })}
                  placeholder="1.2"
                  className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium">Wallet card motto</label>
                <input
                  value={config.walletMotto}
                  onChange={(e) => setConfig({ ...config, walletMotto: e.target.value })}
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Wallet valid thru</label>
                <input
                  value={config.walletValidThru}
                  onChange={(e) => setConfig({ ...config, walletValidThru: e.target.value })}
                  placeholder="12/29"
                  className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-medium">Force update URL (Play Store or APK link)</label>
                <input
                  value={config.updateUrl || ""}
                  onChange={(e) => setConfig({ ...config, updateUrl: e.target.value })}
                  placeholder="https://play.google.com/store/apps/details?id=..."
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-medium">Home ticker line (optional)</label>
                <input
                  value={config.homeTickerText}
                  onChange={(e) => setConfig({ ...config, homeTickerText: e.target.value })}
                  placeholder="Shown discreetly under header when set"
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-border">
              <p className="text-xs font-medium text-text-muted mb-3">Module visibility switches</p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["enableBorrow", "Borrow tab"],
                    ["enableEarn", "Earn tab"],
                    ["enableLearn", "Learn tab"],
                    ["enableAds", "Ad slots"],
                    ["enableComplaints", "Support tickets"],
                  ] as const
                ).map(([key, label]) => {
                  const active = Boolean(config[key]);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setConfig({ ...config, [key]: !active })}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        active
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-surface-elevated text-text-muted border-border"
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5" />}
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Festival Theme Creator */}
          <form onSubmit={saveFestival} className="rounded-xl border border-border bg-surface p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold">
                  {editingId ? "Edit festival theme" : "Create festival or event theme"}
                </h2>
                <p className="text-xs text-text-muted">Start from a preset or customize every hex token</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {FESTIVAL_PRESETS.map((preset) => (
                  <button
                    key={preset.slug}
                    type="button"
                    onClick={() => applyPreset(preset.slug)}
                    className="px-2.5 py-1 rounded-lg border border-border bg-surface-elevated hover:text-text-primary text-[11px] font-medium text-text-muted transition-colors"
                  >
                    {preset.name.replace(" Edition", "")}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Event name</label>
                <input
                  required
                  value={draft.name}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      name: e.target.value,
                      slug:
                        editingId
                          ? draft.slug
                          : e.target.value
                              .toLowerCase()
                              .replace(/[^a-z0-9]+/g, "-")
                              .replace(/^-|-$/g, ""),
                    })
                  }
                  placeholder="Diwali Edition"
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Slug</label>
                <input
                  required
                  pattern="[a-z0-9-]+"
                  value={draft.slug}
                  onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                  placeholder="diwali-2027"
                  className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Greeting headline</label>
                <input
                  required
                  value={draft.greetingTitle}
                  onChange={(e) => setDraft({ ...draft, greetingTitle: e.target.value })}
                  placeholder="Happy Diwali from Creditbuddy"
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Wallet badge tag</label>
                <input
                  value={draft.walletTag}
                  onChange={(e) => setDraft({ ...draft, walletTag: e.target.value })}
                  placeholder="FESTIVE"
                  className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-medium">Greeting subtitle</label>
                <input
                  value={draft.greetingSubtitle}
                  onChange={(e) => setDraft({ ...draft, greetingSubtitle: e.target.value })}
                  placeholder="Bonus quiz coins and festive rewards active this week."
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium">Start date</label>
                <input
                  type="date"
                  value={draft.startAt.slice(0, 10)}
                  onChange={(e) => setDraft({ ...draft, startAt: e.target.value })}
                  className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">End date</label>
                <input
                  type="date"
                  value={draft.endAt.slice(0, 10)}
                  onChange={(e) => setDraft({ ...draft, endAt: e.target.value })}
                  className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 sm:col-span-2">
                {(
                  [
                    ["accentHex", "Accent color"],
                    ["secondaryHex", "Secondary"],
                    ["bannerBgHex", "Banner surface"],
                    ["bannerTextHex", "Banner ink"],
                  ] as const
                ).map(([field, label]) => (
                  <div key={field} className="space-y-1.5">
                    <label className="text-xs font-medium">{label}</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={draft[field]}
                        onChange={(e) => setDraft({ ...draft, [field]: e.target.value })}
                        className="h-9 w-11 rounded-lg border border-border bg-transparent cursor-pointer"
                      />
                      <input
                        value={draft[field]}
                        onChange={(e) => setDraft({ ...draft, [field]: e.target.value })}
                        className="flex-1 font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium">Festival hero artwork (R2, 16:9)</label>
                <div className="flex gap-2">
                  <input
                    value={draft.heroImageUrl || ""}
                    onChange={(e) => setDraft({ ...draft, heroImageUrl: e.target.value })}
                    placeholder="https://..."
                    className="min-w-0 flex-1 font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setPickerField("heroImageUrl")}
                    className="px-2.5 py-2 rounded-xl border border-border bg-surface-elevated hover:border-brand-lime shrink-0"
                    title="Upload or pick hero image"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Wallet card skin (R2, 1.58:1)</label>
                <div className="flex gap-2">
                  <input
                    value={draft.walletArtUrl || ""}
                    onChange={(e) => setDraft({ ...draft, walletArtUrl: e.target.value })}
                    placeholder="https://..."
                    className="min-w-0 flex-1 font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setPickerField("walletArtUrl")}
                    className="px-2.5 py-2 rounded-xl border border-border bg-surface-elevated hover:border-brand-lime shrink-0"
                    title="Upload or pick wallet skin"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setDraft(EMPTY_FESTIVAL);
                  }}
                  className="px-4 py-2 rounded-xl border border-border text-xs font-semibold hover:bg-surface-elevated"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={savingFestival}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                {savingFestival ? "Saving..." : editingId ? "Update theme" : "Save festival theme"}
              </button>
            </div>
          </form>
        </div>

        {/* Live Android Preview */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-xl border border-border bg-surface p-6 space-y-4 sticky top-24">
            <div className="flex items-center gap-2 text-xs font-medium text-text-muted">
              <Smartphone className="w-4 h-4" />
              Live Home preview
            </div>

            <div className="mx-auto w-[260px] rounded-[28px] border-4 border-border bg-[#141414] p-4 space-y-4 text-white">
              <div className="flex items-center justify-between text-[10px] font-mono opacity-60">
                <span>9:41</span>
                <span>Creditbuddy</span>
              </div>

              {config.maintenanceMode ? (
                <div className="rounded-xl border border-danger/50 bg-[#1C1C1C] p-5 text-center space-y-2 my-8">
                  <Power className="w-6 h-6 text-danger mx-auto" />
                  <p className="font-display text-sm font-bold">{config.maintenanceTitle}</p>
                  <p className="text-[11px] text-neutral-400 leading-relaxed">
                    {config.maintenanceMessage}
                  </p>
                </div>
              ) : (
                <>
                  {config.homeTickerText && (
                    <div className="px-2.5 py-1 rounded-lg bg-[#242424] text-[10px] font-mono truncate">
                      {config.homeTickerText}
                    </div>
                  )}

                  {/* Mock wallet card */}
                  <div
                    className="rounded-xl p-4 space-y-4 text-[#181818]"
                    style={{ backgroundColor: activePreview.accentHex || "#D8FF54" }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-xs font-bold">CREDBUD WALLET</span>
                      {activePreview.walletTag && (
                        <span className="px-1.5 py-0.5 rounded bg-[#181818] text-white text-[9px] font-mono font-bold">
                          {activePreview.walletTag}
                        </span>
                      )}
                    </div>
                    <p className="font-display text-lg font-bold tracking-tight">₹30,000</p>
                    <div className="flex items-center justify-between text-[9px] font-mono opacity-80">
                      <span>{config.walletMotto || "YOUR CREDIT. YOUR RULES."}</span>
                      <span>{config.walletValidThru || "12/29"}</span>
                    </div>
                  </div>

                  {/* Festival banner preview */}
                  <div
                    className="rounded-xl p-3.5 border border-white/10 space-y-1.5"
                    style={{
                      backgroundColor: activePreview.bannerBgHex || "#181818",
                      color: activePreview.bannerTextHex || "#FFFFFF",
                    }}
                  >
                    <span
                      className="inline-block px-1.5 py-0.5 rounded text-[9px] font-mono font-bold text-[#181818]"
                      style={{ backgroundColor: activePreview.secondaryHex || "#C575F8" }}
                    >
                      {activePreview.badgeLabel || "EVENT"}
                    </span>
                    <p className="font-display text-xs font-bold leading-snug">
                      {activePreview.greetingTitle || "No festival banner active"}
                    </p>
                    {activePreview.greetingSubtitle && (
                      <p className="text-[10px] opacity-75 leading-snug">
                        {activePreview.greetingSubtitle}
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Scheduled festival list */}
      <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
        <h2 className="font-display text-lg font-bold">Saved festival themes</h2>
        {!festivals.length ? (
          <div className="p-6 rounded-xl bg-surface-elevated border border-border text-xs text-text-muted">
            No festival themes created yet. Pick a preset above to publish your first edition.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {festivals.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-border bg-surface-elevated p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 rounded-full shrink-0 border border-border"
                        style={{ backgroundColor: item.accentHex }}
                      />
                      <span className="font-display text-sm font-bold truncate">{item.name}</span>
                    </div>
                    <p className="text-[11px] font-mono text-text-muted mt-0.5">
                      {item.startAt?.slice(0, 10)} to {item.endAt?.slice(0, 10)}
                    </p>
                  </div>
                  <button
                    onClick={() => toggleFestival(item)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border shrink-0 ${
                      item.enabled
                        ? "bg-success/15 text-success border-success/30"
                        : "bg-surface text-text-muted border-border"
                    }`}
                  >
                    {item.enabled ? "Active" : "Paused"}
                  </button>
                </div>

                <p className="text-xs text-text-muted line-clamp-2">{item.greetingTitle}</p>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                  <button
                    onClick={() => {
                      setEditingId(item.id);
                      const { id: _id, ...rest } = item;
                      setDraft({ ...EMPTY_FESTIVAL, ...rest });
                      window.scrollTo({ top: 320, behavior: "smooth" });
                    }}
                    className="px-2.5 py-1 rounded-lg border border-border text-xs font-medium hover:bg-surface"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => deleteFestival(item.id)}
                    aria-label="Delete festival"
                    className="p-1.5 rounded-lg border border-border text-text-muted hover:text-danger hover:border-danger/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <MediaPickerModal
        open={pickerField !== null}
        onClose={() => setPickerField(null)}
        defaultFolder={pickerField === "walletArtUrl" ? "wallet" : "festivals"}
        defaultPresetId={pickerField === "walletArtUrl" ? "wallet_card" : "banner_16_9"}
        acceptKinds={["image"]}
        title={pickerField === "walletArtUrl" ? "Wallet card skin (1.58:1)" : "Festival hero artwork (16:9)"}
        onSelect={(asset) => {
          if (pickerField) {
            setDraft((d) => ({ ...d, [pickerField]: asset.url }));
          }
        }}
      />
    </div>
  );
}
