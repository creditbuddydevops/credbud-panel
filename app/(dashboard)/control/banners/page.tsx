"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2, Smartphone, AlertCircle, Image as ImageIcon, X } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/apiFetch";
import { MediaPickerModal } from "@/components/media/MediaPickerModal";

interface BannerItem {
  id: string;
  title: string;
  body: string;
  displayType?: "banner" | "popup";
  placement: "home_top" | "popup_launch" | "borrow_top" | "earn_top" | "learn_top" | "profile_top";
  popupFrequency?: "every_open" | "once_per_day" | "once_ever";
  tone: "lime" | "lavender" | "carbon" | "red" | "white";
  badgeText: string;
  imageUrl: string;
  ctaText: string;
  secondaryCtaText?: string;
  ctaLink: string;
  targetVersion: string;
  dismissible: boolean;
  enabled: boolean;
  priority: number;
  startAt: string;
  endAt: string;
}

const EMPTY_BANNER: Omit<BannerItem, "id"> = {
  title: "",
  body: "",
  displayType: "banner",
  placement: "home_top",
  popupFrequency: "once_per_day",
  tone: "lavender",
  badgeText: "NEW",
  imageUrl: "",
  ctaText: "Check it out",
  secondaryCtaText: "Close",
  ctaLink: "earn",
  targetVersion: "",
  dismissible: true,
  enabled: true,
  priority: 50,
  startAt: "",
  endAt: "",
};

const TONE_STYLES: Record<BannerItem["tone"], string> = {
  lime: "bg-[#D8FF54] text-[#181818]",
  lavender: "bg-[#C575F8] text-[#181818]",
  carbon: "bg-[#181818] text-white border border-white/15",
  red: "bg-[#FF4D4F] text-white",
  white: "bg-white text-[#181818]",
};

function resolveType(item: Pick<BannerItem, "displayType" | "placement">): "banner" | "popup" {
  if (item.displayType === "popup" || item.placement === "popup_launch") return "popup";
  return "banner";
}

export default function BannersControlPage() {
  const [items, setItems] = useState<BannerItem[]>([]);
  const [draft, setDraft] = useState<Omit<BannerItem, "id">>(EMPTY_BANNER);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [listFilter, setListFilter] = useState<"all" | "banner" | "popup">("all");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);

  const isPopup = resolveType(draft) === "popup";

  const load = async () => {
    setError("");
    try {
      const res = await apiFetch<{ data: BannerItem[] }>("/api/control/banners");
      setItems(res.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load banners & popups.");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const setDisplayType = (next: "banner" | "popup") => {
    setDraft((prev) => ({
      ...prev,
      displayType: next,
      placement:
        next === "popup"
          ? "popup_launch"
          : prev.placement === "popup_launch"
          ? "home_top"
          : prev.placement,
      ctaText: next === "popup" && !prev.ctaText ? "Got it" : prev.ctaText,
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      ...draft,
      displayType: isPopup ? "popup" : "banner",
      placement: isPopup
        ? "popup_launch"
        : draft.placement === "popup_launch"
        ? "home_top"
        : draft.placement,
      popupFrequency: draft.popupFrequency || "once_per_day",
      secondaryCtaText: draft.secondaryCtaText || "Close",
    };
    try {
      if (editingId) {
        await apiFetch(`/api/control/banners/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast.success(isPopup ? "Launch popup updated" : "Banner updated");
      } else {
        await apiFetch("/api/control/banners", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast.success(isPopup ? "Launch popup published" : "Banner published");
      }
      setDraft(EMPTY_BANNER);
      setEditingId(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const toggleEnabled = async (b: BannerItem) => {
    try {
      await apiFetch(`/api/control/banners/${b.id}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: !b.enabled }),
      });
      setItems((prev) => prev.map((x) => (x.id === b.id ? { ...x, enabled: !b.enabled } : x)));
      toast.success(!b.enabled ? "Enabled live" : "Paused");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Toggle failed");
    }
  };

  const remove = async (id: string) => {
    try {
      await apiFetch(`/api/control/banners/${id}`, { method: "DELETE" });
      setItems((prev) => prev.filter((x) => x.id !== id));
      toast.success("Deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const filteredItems = items.filter((item) => {
    if (listFilter === "all") return true;
    return resolveType(item) === listFilter;
  });

  const bannerCount = items.filter((i) => resolveType(i) === "banner").length;
  const popupCount = items.filter((i) => resolveType(i) === "popup").length;

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-[-0.03em]">
          Banners &amp;{" "}
          <span className="font-serif italic font-normal text-brand-lavender">
            popups
          </span>
        </h1>
        <p className="text-sm text-text-muted mt-1">
          Choose between an inline screen banner or a launch popup dialog that opens automatically when users enter the app.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl border border-danger/40 bg-danger/10 text-danger text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleSave} className="lg:col-span-8 rounded-xl border border-border bg-surface p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold">
              {editingId ? (isPopup ? "Edit launch popup" : "Edit banner") : "Create new announcement"}
            </h2>
          </div>

          {/* Explicit Banner vs Popup Switch */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setDisplayType("banner")}
              className={`text-left rounded-xl border p-4 transition-colors ${
                !isPopup
                  ? "border-brand-lime bg-brand-lime/10"
                  : "border-border bg-surface-elevated hover:border-border/80"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-bold">Banner</span>
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                    !isPopup ? "bg-brand-lime text-brand-carbon" : "bg-surface text-text-muted"
                  }`}
                >
                  INLINE
                </span>
              </div>
              <p className="text-xs text-text-muted mt-1">
                Sits neatly at the top of a chosen screen (Home, Borrow, Earn, Learn, or Profile).
              </p>
            </button>

            <button
              type="button"
              onClick={() => setDisplayType("popup")}
              className={`text-left rounded-xl border p-4 transition-colors ${
                isPopup
                  ? "border-brand-lavender bg-brand-lavender/10"
                  : "border-border bg-surface-elevated hover:border-border/80"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-bold">Popup</span>
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                    isPopup ? "bg-brand-lavender text-brand-carbon" : "bg-surface text-text-muted"
                  }`}
                >
                  APP OPEN
                </span>
              </div>
              <p className="text-xs text-text-muted mt-1">
                Opens as a centered modal dialog as soon as the user opens the app.
              </p>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium">Headline</label>
              <input
                required
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder={isPopup ? "Welcome to Creditbuddy v1.8" : "Medical line opens this week"}
                className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Badge label</label>
              <input
                value={draft.badgeText}
                onChange={(e) => setDraft({ ...draft, badgeText: e.target.value })}
                placeholder="NEW"
                className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs font-medium">Body copy</label>
              <textarea
                required
                rows={3}
                value={draft.body}
                onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                placeholder="Explain what changed or what action to take."
                className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
            </div>

            {!isPopup ? (
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Target screen</label>
                <select
                  value={draft.placement === "popup_launch" ? "home_top" : draft.placement}
                  onChange={(e) => setDraft({ ...draft, placement: e.target.value as BannerItem["placement"] })}
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                >
                  <option value="home_top">Home screen top</option>
                  <option value="borrow_top">Borrow screen top</option>
                  <option value="earn_top">Earn screen top</option>
                  <option value="learn_top">Learn screen top</option>
                  <option value="profile_top">Profile screen top</option>
                </select>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Show frequency</label>
                <select
                  value={draft.popupFrequency || "once_per_day"}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      popupFrequency: e.target.value as NonNullable<BannerItem["popupFrequency"]>,
                    })
                  }
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                >
                  <option value="every_open">Every time user opens the app</option>
                  <option value="once_per_day">Once per day</option>
                  <option value="once_ever">Once per user (never repeat)</option>
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Card tone</label>
              <select
                value={draft.tone}
                onChange={(e) => setDraft({ ...draft, tone: e.target.value as BannerItem["tone"] })}
                className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
              >
                <option value="lavender">Electric lavender (#C575F8)</option>
                <option value="lime">Acid lime (#D8FF54)</option>
                <option value="carbon">Carbon (#181818)</option>
                <option value="red">Emergency red (#FF4D4F)</option>
                <option value="white">Paper white (#FFFFFF)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Primary button text</label>
              <input
                value={draft.ctaText}
                onChange={(e) => setDraft({ ...draft, ctaText: e.target.value })}
                placeholder={isPopup ? "Open Learn" : "Open Earn"}
                className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Target route or https URL</label>
              <input
                value={draft.ctaLink}
                onChange={(e) => setDraft({ ...draft, ctaLink: e.target.value })}
                placeholder="home / borrow / earn / learn / profile / https://..."
                className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
            </div>

            {isPopup && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Dismiss button text</label>
                <input
                  value={draft.secondaryCtaText || "Close"}
                  onChange={(e) => setDraft({ ...draft, secondaryCtaText: e.target.value })}
                  placeholder="Maybe later"
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Priority (higher shows first)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={draft.priority}
                onChange={(e) => setDraft({ ...draft, priority: Number(e.target.value) || 0 })}
                className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Target version (optional)</label>
              <input
                value={draft.targetVersion}
                onChange={(e) => setDraft({ ...draft, targetVersion: e.target.value })}
                placeholder="1.7"
                className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs font-medium">
                {isPopup ? "Popup hero image (Cloudflare R2, 16:9)" : "Banner image (Cloudflare R2)"}
              </label>
              <div className="flex gap-2">
                <input
                  value={draft.imageUrl}
                  onChange={(e) => setDraft({ ...draft, imageUrl: e.target.value })}
                  placeholder="https://pub-...r2.dev/panel-app/banners/..."
                  className="flex-1 font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs focus:border-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-surface-elevated hover:border-brand-lime text-xs font-semibold shrink-0"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Upload / pick
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={draft.dismissible}
                onChange={(e) => setDraft({ ...draft, dismissible: e.target.checked })}
                className="rounded border-border"
              />
              {isPopup ? "Allow users to close/skip popup" : "Allow users to dismiss banner"}
            </label>

            <div className="flex items-center gap-2">
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setDraft(EMPTY_BANNER);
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
                {saving
                  ? "Saving..."
                  : editingId
                  ? isPopup
                    ? "Update popup"
                    : "Update banner"
                  : isPopup
                  ? "Publish popup"
                  : "Publish banner"}
              </button>
            </div>
          </div>
        </form>

        {/* Context-Aware Live Preview */}
        <div className="lg:col-span-4 rounded-xl border border-border bg-surface p-6 space-y-4">
          <div className="flex items-center justify-between text-xs text-text-muted">
            <span className="inline-flex items-center gap-2">
              <Smartphone className="w-4 h-4" />
              {isPopup ? "App-open popup preview" : `Inline preview (${draft.placement.replace("_top", "")})`}
            </span>
            <span className="font-mono text-[10px] uppercase">
              {isPopup ? draft.popupFrequency?.replace(/_/g, " ") : "banner"}
            </span>
          </div>

          {isPopup ? (
            <div className="rounded-[24px] border-4 border-border bg-[#0C0C0C] p-4 min-h-[360px] flex items-center justify-center relative">
              <div className={`w-full rounded-2xl overflow-hidden ${TONE_STYLES[draft.tone]}`}>
                {draft.imageUrl && (
                  <img src={draft.imageUrl} alt="Popup preview" className="w-full h-32 object-cover" />
                )}
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    {draft.badgeText ? (
                      <span className="inline-block px-2 py-0.5 rounded bg-black/15 text-[10px] font-mono font-bold">
                        {draft.badgeText}
                      </span>
                    ) : (
                      <span />
                    )}
                    {draft.dismissible && <X className="w-3.5 h-3.5 opacity-60" />}
                  </div>
                  <p className="font-display text-base font-bold leading-snug">
                    {draft.title || "Your popup headline"}
                  </p>
                  <p className="text-xs opacity-85 leading-relaxed">
                    {draft.body || "Shown automatically when the user opens Creditbuddy."}
                  </p>
                  <div className="flex gap-2 pt-1">
                    {draft.ctaText && (
                      <span className="flex-1 text-center px-3 py-2 rounded-lg bg-[#181818] text-white text-xs font-semibold">
                        {draft.ctaText}
                      </span>
                    )}
                    {draft.dismissible && (
                      <span className="px-3 py-2 rounded-lg border border-current/25 text-xs font-semibold">
                        {draft.secondaryCtaText || "Close"}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className={`rounded-xl overflow-hidden ${TONE_STYLES[draft.tone]}`}>
              {draft.imageUrl && (
                <img src={draft.imageUrl} alt="Banner preview" className="w-full h-28 object-cover" />
              )}
              <div className="p-4 space-y-2">
                <div className="flex items-center justify-between">
                  {draft.badgeText ? (
                    <span className="inline-block px-2 py-0.5 rounded bg-black/15 text-[10px] font-mono font-bold">
                      {draft.badgeText}
                    </span>
                  ) : (
                    <span />
                  )}
                  {draft.dismissible && <X className="w-3.5 h-3.5 opacity-60" />}
                </div>
                <p className="font-display text-sm font-bold leading-snug">
                  {draft.title || "Your banner headline"}
                </p>
                <p className="text-xs opacity-85 leading-relaxed">
                  {draft.body || "Short message pinned at the top of the screen."}
                </p>
                {draft.ctaText && (
                  <span className="inline-block mt-1 px-3 py-1 rounded-lg bg-[#181818] text-white text-[11px] font-semibold">
                    {draft.ctaText}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Existing items with type filter */}
      <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold">
            All banners &amp; popups ({filteredItems.length})
          </h2>
          <div className="flex gap-1 p-1 rounded-xl border border-border bg-surface-elevated text-xs">
            {(
              [
                ["all", `All (${items.length})`],
                ["banner", `Banners (${bannerCount})`],
                ["popup", `Popups (${popupCount})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setListFilter(id)}
                className={`px-3 py-1 rounded-lg font-semibold ${
                  listFilter === id ? "bg-primary text-primary-foreground" : "text-text-muted"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {!filteredItems.length ? (
          <p className="text-xs text-text-muted p-4 rounded-xl bg-surface-elevated border border-border">
            No {listFilter === "all" ? "banners or popups" : `${listFilter}s`} created yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {filteredItems.map((item) => {
              const kind = resolveType(item);
              return (
                <div
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-surface-elevated border border-border"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                          kind === "popup"
                            ? "bg-brand-lavender text-brand-carbon"
                            : "bg-brand-lime text-brand-carbon"
                        }`}
                      >
                        {kind === "popup" ? "POPUP" : "BANNER"}
                      </span>
                      <span className="font-display text-sm font-bold">{item.title}</span>
                      <span className="px-2 py-0.5 rounded font-mono text-[10px] bg-surface border border-border text-text-muted">
                        {kind === "popup"
                          ? (item.popupFrequency || "once_per_day").replace(/_/g, " ")
                          : item.placement.replace("_top", " top")}
                      </span>
                      <span className="px-2 py-0.5 rounded font-mono text-[10px] bg-surface border border-border text-text-muted">
                        p{item.priority}
                      </span>
                    </div>
                    <p className="text-xs text-text-muted truncate max-w-xl">{item.body}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => toggleEnabled(item)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border ${
                        item.enabled
                          ? "bg-success/15 text-success border-success/30"
                          : "bg-surface text-text-muted border-border"
                      }`}
                    >
                      {item.enabled ? "Live" : "Paused"}
                    </button>
                    <button
                      onClick={() => {
                        const { id: _id, ...rest } = item;
                        setEditingId(item.id);
                        setDraft({
                          ...EMPTY_BANNER,
                          ...rest,
                          displayType: resolveType(item),
                        });
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="px-2.5 py-1 rounded-lg border border-border text-xs font-medium hover:bg-surface"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => remove(item.id)}
                      aria-label="Delete"
                      className="p-1.5 rounded-lg border border-border text-text-muted hover:text-danger"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <MediaPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        defaultFolder="banners"
        defaultPresetId="banner_16_9"
        acceptKinds={["image"]}
        title={isPopup ? "Popup hero image (R2)" : "Banner image (R2)"}
        onSelect={(asset) => setDraft((d) => ({ ...d, imageUrl: asset.url }))}
      />
    </div>
  );
}
