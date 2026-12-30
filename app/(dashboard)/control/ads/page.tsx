"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2, Save, AlertCircle, Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/apiFetch";
import { DEFAULT_APP_CONFIG, type AppConfig } from "@/lib/controlDefaults";
import { MediaPickerModal } from "@/components/media/MediaPickerModal";

interface AdSlot {
  id: string;
  title: string;
  sponsor: string;
  description: string;
  placement: "watch_earn" | "home_native" | "earn_banner" | "interstitial_soft";
  ctaText: string;
  targetUrl: string;
  mediaUrl: string;
  rewardCoins: number;
  durationSec: number;
  dailyCapPerUser: number;
  priority: number;
  enabled: boolean;
}

const EMPTY_AD: Omit<AdSlot, "id"> = {
  title: "",
  sponsor: "",
  description: "",
  placement: "watch_earn",
  ctaText: "Watch & earn",
  targetUrl: "",
  mediaUrl: "",
  rewardCoins: 10,
  durationSec: 15,
  dailyCapPerUser: 5,
  priority: 50,
  enabled: true,
};

export default function AdsControlPage() {
  const [ads, setAds] = useState<AdSlot[]>([]);
  const [appConfig, setAppConfig] = useState<AppConfig>(DEFAULT_APP_CONFIG);
  const [draft, setDraft] = useState<Omit<AdSlot, "id">>(EMPTY_AD);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingHome, setSavingHome] = useState(false);
  const [error, setError] = useState("");
  const [pickerTarget, setPickerTarget] = useState<"home" | "slot" | null>(null);

  const load = async () => {
    setError("");
    try {
      const [adsRes, cfgRes] = await Promise.all([
        apiFetch<{ data: AdSlot[] }>("/api/control/ads"),
        apiFetch<{ data: AppConfig }>("/api/control/config?scope=app"),
      ]);
      setAds(adsRes.data || []);
      setAppConfig({ ...DEFAULT_APP_CONFIG, ...cfgRes.data });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load ads.");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const saveHomeSponsor = async () => {
    setSavingHome(true);
    try {
      await apiFetch("/api/control/config?scope=app", {
        method: "PUT",
        body: JSON.stringify(appConfig),
      });
      toast.success("Home sponsor card saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingHome(false);
    }
  };

  const handleSaveAd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await apiFetch(`/api/control/ads/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(draft),
        });
        toast.success("Ad slot updated");
      } else {
        await apiFetch("/api/control/ads", {
          method: "POST",
          body: JSON.stringify(draft),
        });
        toast.success("Ad slot added");
      }
      setDraft(EMPTY_AD);
      setEditingId(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save ad slot");
    } finally {
      setSaving(false);
    }
  };

  const toggleAd = async (ad: AdSlot) => {
    try {
      await apiFetch(`/api/control/ads/${ad.id}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: !ad.enabled }),
      });
      setAds((prev) => prev.map((x) => (x.id === ad.id ? { ...x, enabled: !ad.enabled } : x)));
      toast.success(!ad.enabled ? "Ad activated" : "Ad paused");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    }
  };

  const removeAd = async (id: string) => {
    try {
      await apiFetch(`/api/control/ads/${id}`, { method: "DELETE" });
      setAds((prev) => prev.filter((x) => x.id !== id));
      toast.success("Ad deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-[-0.03em]">
          Ads &amp;{" "}
          <span className="font-serif italic font-normal text-brand-lavender">
            sponsors
          </span>
        </h1>
        <p className="text-sm text-text-muted mt-1">
          Configure Watch &amp; Earn reward ads and the optional native sponsor card on Home.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl border border-danger/40 bg-danger/10 text-danger text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      {/* Home Sponsor Card */}
      <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h2 className="font-display text-lg font-bold">Home native sponsor card</h2>
            <p className="text-xs text-text-muted">Shown below credit lines when enabled</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setAppConfig((c) => ({ ...c, homeSponsorEnabled: !c.homeSponsorEnabled }))
              }
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                appConfig.homeSponsorEnabled
                  ? "bg-success/15 text-success border-success/30"
                  : "bg-surface-elevated text-text-muted border-border"
              }`}
            >
              {appConfig.homeSponsorEnabled ? "Shown on Home" : "Hidden"}
            </button>
            <button
              type="button"
              onClick={saveHomeSponsor}
              disabled={savingHome}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
            >
              <Save className="w-3.5 h-3.5" />
              {savingHome ? "Saving..." : "Save"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Sponsor title</label>
            <input
              value={appConfig.homeSponsorTitle}
              onChange={(e) => setAppConfig({ ...appConfig, homeSponsorTitle: e.target.value })}
              placeholder="Student laptop protection plan"
              className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Button label</label>
            <input
              value={appConfig.homeSponsorCta}
              onChange={(e) => setAppConfig({ ...appConfig, homeSponsorCta: e.target.value })}
              className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Subtitle</label>
            <input
              value={appConfig.homeSponsorSubtitle}
              onChange={(e) => setAppConfig({ ...appConfig, homeSponsorSubtitle: e.target.value })}
              placeholder="Zero-cost student offer through March."
              className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Target https URL</label>
            <input
              value={appConfig.homeSponsorUrl || ""}
              onChange={(e) => setAppConfig({ ...appConfig, homeSponsorUrl: e.target.value })}
              placeholder="https://..."
              className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <label className="text-xs font-medium">Sponsor image (Cloudflare R2)</label>
            <div className="flex gap-2">
              <input
                value={appConfig.homeSponsorImageUrl || ""}
                onChange={(e) => setAppConfig({ ...appConfig, homeSponsorImageUrl: e.target.value })}
                placeholder="https://cdn.../sponsor.webp"
                className="flex-1 font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setPickerTarget("home")}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-surface-elevated hover:border-brand-lime text-xs font-semibold shrink-0"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Upload / pick
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Create / Edit Ad Slot */}
      <form onSubmit={handleSaveAd} className="rounded-xl border border-border bg-surface p-6 space-y-4">
        <h2 className="font-display text-lg font-bold">
          {editingId ? "Edit ad slot" : "Add ad slot"}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Title</label>
            <input
              required
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="Student SIM offer"
              className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Sponsor brand</label>
            <input
              required
              value={draft.sponsor}
              onChange={(e) => setDraft({ ...draft, sponsor: e.target.value })}
              placeholder="Acme Telecom"
              className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Placement</label>
            <select
              value={draft.placement}
              onChange={(e) => setDraft({ ...draft, placement: e.target.value as AdSlot["placement"] })}
              className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            >
              <option value="watch_earn">Watch &amp; Earn queue</option>
              <option value="home_native">Home native card</option>
              <option value="earn_banner">Earn banner</option>
              <option value="interstitial_soft">Soft interstitial</option>
            </select>
            <p className="text-[11px] text-text-muted">
              {draft.placement === "watch_earn"
                ? "Shows in Earn under Watch & earn."
                : draft.placement === "home_native"
                ? "Shows as a sponsored card on Home."
                : draft.placement === "earn_banner"
                ? "Shows as a sponsored banner on Earn."
                : "Not auto-shown in the current Android build."}
            </p>
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <label className="text-xs font-medium">Description</label>
            <input
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              placeholder="Short pitch shown before reward is granted."
              className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">CTA label</label>
            <input
              value={draft.ctaText}
              onChange={(e) => setDraft({ ...draft, ctaText: e.target.value })}
              className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Reward coins</label>
            <input
              type="number"
              min={0}
              max={500}
              value={draft.rewardCoins}
              onChange={(e) => setDraft({ ...draft, rewardCoins: Number(e.target.value) || 0 })}
              className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Duration (seconds)</label>
            <input
              type="number"
              min={0}
              max={120}
              value={draft.durationSec}
              onChange={(e) => setDraft({ ...draft, durationSec: Number(e.target.value) || 0 })}
              className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Daily cap per user</label>
            <input
              type="number"
              min={1}
              max={50}
              value={draft.dailyCapPerUser}
              onChange={(e) => setDraft({ ...draft, dailyCapPerUser: Number(e.target.value) || 1 })}
              className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <label className="text-xs font-medium">Target https URL</label>
            <input
              value={draft.targetUrl}
              onChange={(e) => setDraft({ ...draft, targetUrl: e.target.value })}
              placeholder="https://..."
              className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Priority</label>
            <input
              type="number"
              min={0}
              max={100}
              value={draft.priority}
              onChange={(e) => setDraft({ ...draft, priority: Number(e.target.value) || 0 })}
              className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>
          <div className="sm:col-span-3 space-y-1.5">
            <label className="text-xs font-medium">Ad image or video (Cloudflare R2)</label>
            <div className="flex gap-2">
              <input
                value={draft.mediaUrl}
                onChange={(e) => setDraft({ ...draft, mediaUrl: e.target.value })}
                placeholder="https://cdn.../creative.webp or .mp4"
                className="flex-1 font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setPickerTarget("slot")}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-surface-elevated hover:border-brand-lime text-xs font-semibold shrink-0"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Upload / pick
              </button>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setDraft(EMPTY_AD);
              }}
              className="px-4 py-2 rounded-xl border border-border text-xs font-semibold"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            {saving ? "Saving..." : editingId ? "Update slot" : "Create slot"}
          </button>
        </div>
      </form>

      {/* Active ad list */}
      <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
        <h2 className="font-display text-lg font-bold">Configured ad slots ({ads.length})</h2>
        {!ads.length ? (
          <p className="text-xs text-text-muted p-4 rounded-xl bg-surface-elevated border border-border">
            No ad slots configured yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-text-muted">
                  <th className="py-2.5 px-3">Slot</th>
                  <th className="py-2.5 px-3">Placement</th>
                  <th className="py-2.5 px-3">Reward</th>
                  <th className="py-2.5 px-3">Cap</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ads.map((ad) => (
                  <tr key={ad.id}>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-text-primary">{ad.title}</p>
                      <p className="text-[11px] text-text-muted">{ad.sponsor}</p>
                    </td>
                    <td className="py-3 px-3 font-mono text-text-muted">{ad.placement}</td>
                    <td className="py-3 px-3 font-mono">+{ad.rewardCoins} coins</td>
                    <td className="py-3 px-3 font-mono">{ad.dailyCapPerUser}/day</td>
                    <td className="py-3 px-3">
                      <button
                        onClick={() => toggleAd(ad)}
                        className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold border ${
                          ad.enabled
                            ? "bg-success/15 text-success border-success/30"
                            : "bg-surface-elevated text-text-muted border-border"
                        }`}
                      >
                        {ad.enabled ? "Active" : "Paused"}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex gap-2">
                        <button
                          onClick={() => {
                            const { id: _id, ...rest } = ad;
                            setEditingId(ad.id);
                            setDraft({ ...EMPTY_AD, ...rest });
                          }}
                          className="px-2.5 py-1 rounded-lg border border-border hover:bg-surface-elevated"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => removeAd(ad.id)}
                          aria-label="Delete ad"
                          className="p-1.5 rounded-lg border border-border text-text-muted hover:text-danger"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <MediaPickerModal
        open={pickerTarget !== null}
        onClose={() => setPickerTarget(null)}
        defaultFolder={pickerTarget === "home" ? "ads" : draft.placement === "watch_earn" ? "videos" : "ads"}
        defaultPresetId={pickerTarget === "home" ? "square" : "banner_16_9"}
        acceptKinds={pickerTarget === "home" ? ["image"] : ["image", "video"]}
        title="Sponsor / ad media (R2)"
        onSelect={(asset) => {
          if (pickerTarget === "home") {
            setAppConfig((c) => ({ ...c, homeSponsorImageUrl: asset.url }));
          } else {
            setDraft((d) => ({ ...d, mediaUrl: asset.url }));
          }
        }}
      />
    </div>
  );
}
