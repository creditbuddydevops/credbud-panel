"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Upload,
  Search,
  Copy,
  Check,
  Trash2,
  SlidersHorizontal,
  Grid,
  List,
  Film,
  FileText,
  Music,
  Braces,
  AlertCircle,
  X,
  HardDrive,
  Save,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/apiFetch";
import {
  DEFAULT_MEDIA_LIMITS,
  MEDIA_FOLDERS,
  formatBytes,
  type MediaAssetRecord,
  type MediaFolder,
  type MediaLimitsConfig,
} from "@/lib/media/config";
import { ImageCropperModal } from "@/components/media/ImageCropperModal";
import { formatRelativeTime } from "@/lib/utils";

interface R2StatusPayload {
  configured: boolean;
  hasAccountId: boolean;
  hasAccessKey: boolean;
  hasSecretKey: boolean;
  hasBucket: boolean;
  hasPublicUrl: boolean;
  bucketName: string | null;
  publicBaseUrl: string | null;
}

interface MediaStats {
  totalCount: number;
  totalBytes: number;
  quotaBytes: number;
  byKind: Record<string, number>;
}

export default function MediaLibraryPage() {
  const [items, setItems] = useState<MediaAssetRecord[]>([]);
  const [stats, setStats] = useState<MediaStats>({
    totalCount: 0,
    totalBytes: 0,
    quotaBytes: 5 * 1024 * 1024 * 1024,
    byKind: {},
  });
  const [limits, setLimits] = useState<MediaLimitsConfig>(DEFAULT_MEDIA_LIMITS);
  const [r2, setR2] = useState<R2StatusPayload | null>(null);
  const [folder, setFolder] = useState<string>("all");
  const [kind, setKind] = useState<string>("all");
  const [q, setQ] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [uploadFolder, setUploadFolder] = useState<MediaFolder>("banners");
  const [dragOver, setDragOver] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [selected, setSelected] = useState<MediaAssetRecord | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAlt, setEditAlt] = useState("");
  const [editFolder, setEditFolder] = useState<MediaFolder>("general");
  const [editTags, setEditTags] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showLimits, setShowLimits] = useState(false);
  const [savingLimits, setSavingLimits] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const qs = new URLSearchParams({ folder, kind, q }).toString();
      const res = await apiFetch<{
        data: MediaAssetRecord[];
        stats: MediaStats;
        limits: MediaLimitsConfig;
        r2: R2StatusPayload;
      }>(`/api/media?${qs}`);
      setItems(res.data || []);
      setStats(res.stats);
      setLimits(res.limits || DEFAULT_MEDIA_LIMITS);
      setR2(res.r2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load media library.");
    }
  }, [folder, kind, q]);

  useEffect(() => {
    load();
  }, [load]);

  const handleFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    if (!arr.length) return;
    const first = arr[0];

    if (first.type.startsWith("image/") && first.type !== "image/gif") {
      setCropFile(first);
      return;
    }

    setUploading(true);
    let okCount = 0;
    for (const file of arr) {
      try {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("folder", uploadFolder);
        fd.append("title", file.name.replace(/\.[^.]+$/, ""));
        const res = await fetch("/api/media/upload", {
          method: "POST",
          credentials: "same-origin",
          body: fd,
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || `Failed: ${file.name}`);
        okCount++;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : `Upload failed for ${file.name}`);
      }
    }
    setUploading(false);
    if (okCount > 0) {
      toast.success(`Uploaded ${okCount} file(s) to Cloudflare R2`);
      await load();
    }
  };

  // Clipboard paste image support (Ctrl+V)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      const file = Array.from(e.clipboardData?.files || []).find((f) => f.type.startsWith("image/"));
      if (file) {
        e.preventDefault();
        setCropFile(file);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const openInspector = (asset: MediaAssetRecord) => {
    setSelected(asset);
    setEditTitle(asset.title);
    setEditAlt(asset.alt || "");
    setEditFolder(asset.folder);
    setEditTags((asset.tags || []).join(", "));
  };

  const saveMetadata = async () => {
    if (!selected) return;
    try {
      await apiFetch(`/api/media/${selected.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: editTitle.trim(),
          alt: editAlt.trim(),
          folder: editFolder,
          tags: editTags.split(",").map((t) => t.trim()).filter(Boolean),
        }),
      });
      toast.success("Asset metadata saved");
      await load();
      setSelected(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    }
  };

  const deleteAsset = async (asset: MediaAssetRecord) => {
    if (!window.confirm(`Delete '${asset.title}' from Cloudflare R2 permanently?`)) return;
    try {
      await apiFetch(`/api/media/${asset.id}`, { method: "DELETE" });
      toast.success("Asset deleted from R2");
      setSelected(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const saveLimits = async () => {
    setSavingLimits(true);
    try {
      await apiFetch("/api/media/config", {
        method: "PUT",
        body: JSON.stringify(limits),
      });
      toast.success("Upload limits updated");
      setShowLimits(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Only Admin/Owner can update upload limits");
    } finally {
      setSavingLimits(false);
    }
  };

  const copyText = (id: string, value: string, label: string) => {
    navigator.clipboard.writeText(value);
    setCopiedId(id);
    toast.success(`${label} copied`);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const quotaPct = Math.min(100, Math.round((stats.totalBytes / Math.max(1, stats.quotaBytes)) * 100));

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-[-0.03em]">
            Media &amp;{" "}
            <span className="font-serif italic font-normal text-brand-lavender">
              Cloudflare R2
            </span>
          </h1>
          <p className="text-sm text-text-muted mt-1">
            Upload, crop, optimize, and serve banners, ads, videos, PDFs, and festival art from R2 edge storage.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowLimits((v) => !v)}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-border bg-surface text-xs font-semibold hover:bg-surface-elevated"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Upload limits &amp; policy
        </button>
      </div>

      {/* R2 Setup Readiness Banner */}
      {r2 && !r2.configured && (
        <div className="rounded-xl border border-warning/40 bg-warning/10 p-5 space-y-2 text-xs">
          <div className="flex items-center gap-2 font-semibold text-warning">
            <AlertCircle className="w-4 h-4" />
            Cloudflare R2 credentials missing in .env.local
          </div>
          <p className="text-text-muted">
            Add these server-only environment variables in <span className="font-mono">.env.local</span> (or your host dashboard) and restart:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 pt-1 font-mono text-[11px]">
            {(
              [
                ["R2_ACCOUNT_ID", r2.hasAccountId],
                ["R2_ACCESS_KEY_ID", r2.hasAccessKey],
                ["R2_SECRET_ACCESS_KEY", r2.hasSecretKey],
                ["R2_BUCKET_NAME", r2.hasBucket],
                ["R2_PUBLIC_BASE_URL (opt)", r2.hasPublicUrl],
              ] as const
            ).map(([label, ok]) => (
              <div
                key={label}
                className={`px-2.5 py-1.5 rounded-lg border ${
                  ok ? "border-success/30 text-success bg-success/10" : "border-border text-text-muted bg-surface"
                }`}
              >
                {ok ? "OK " : "MISSING "}
                {label}
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl border border-danger/40 bg-danger/10 text-danger text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      {/* Storage Quota + Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="md:col-span-2 rounded-xl border border-border bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-2 font-semibold">
              <HardDrive className="w-4 h-4 text-brand-lime" />
              Bucket storage ({r2?.bucketName || "unconfigured"})
            </span>
            <span className="font-mono text-text-muted">
              {formatBytes(stats.totalBytes)} / {limits.totalQuotaGb} GB ({quotaPct}%)
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-surface-elevated border border-border overflow-hidden">
            <div
              className={`h-full transition-all ${
                quotaPct > 85 ? "bg-danger" : quotaPct > 60 ? "bg-warning" : "bg-brand-lime"
              }`}
              style={{ width: `${Math.max(2, quotaPct)}%` }}
            />
          </div>
          <p className="text-[11px] text-text-muted font-mono">
            {r2?.hasPublicUrl
              ? `CDN domain: ${r2.publicBaseUrl}`
              : "Serving via /api/media/public proxy (attach R2_PUBLIC_BASE_URL for direct CDN edge caching)."}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs text-text-muted">Total assets</p>
          <p className="font-display text-2xl font-bold mt-1">{stats.totalCount}</p>
          <p className="text-[11px] font-mono text-text-muted mt-1">
            {stats.byKind.image || 0} img &middot; {stats.byKind.video || 0} vid &middot; {stats.byKind.document || 0} pdf
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs text-text-muted">Active upload limits</p>
          <p className="font-mono text-sm font-bold mt-2">
            IMG {limits.maxImageMb} MB &middot; VID {limits.maxVideoMb} MB
          </p>
          <p className="text-[11px] font-mono text-text-muted mt-1">
            PDF {limits.maxDocumentMb} MB &middot; Max {limits.maxImageWidthPx}px &middot; No SVG
          </p>
        </div>
      </div>

      {/* Limits & Policy Panel */}
      {showLimits && (
        <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold">Upload limits &amp; format policy</h2>
              <p className="text-xs text-text-muted">
                Enforced server-side with binary magic-byte inspection. SVG/HTML/executables are always blocked.
              </p>
            </div>
            <button
              type="button"
              disabled={savingLimits}
              onClick={saveLimits}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {savingLimits ? "Saving..." : "Save limits"}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            {(
              [
                ["maxImageMb", "Max image (MB)"],
                ["maxVideoMb", "Max video (MB)"],
                ["maxDocumentMb", "Max PDF (MB)"],
                ["maxAudioMb", "Max audio (MB)"],
                ["maxLottieKb", "Max Lottie (KB)"],
                ["maxImageWidthPx", "Max width (px)"],
                ["maxImageHeightPx", "Max height (px)"],
                ["totalQuotaGb", "Total quota (GB)"],
              ] as const
            ).map(([field, label]) => (
              <div key={field} className="space-y-1">
                <label className="font-medium">{label}</label>
                <input
                  type="number"
                  min={0.5}
                  step={field === "totalQuotaGb" || field === "maxImageMb" ? 0.5 : 1}
                  value={limits[field]}
                  onChange={(e) => setLimits({ ...limits, [field]: Number(e.target.value) || 1 })}
                  className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            {(
              [
                ["allowImages", "JPEG/PNG/WebP/GIF"],
                ["allowVideos", "MP4/WebM"],
                ["allowDocuments", "PDF"],
                ["allowAudio", "MP3"],
                ["allowLottie", "Lottie JSON"],
              ] as const
            ).map(([flag, label]) => (
              <button
                key={flag}
                type="button"
                onClick={() => setLimits({ ...limits, [flag]: !limits[flag] })}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                  limits[flag]
                    ? "bg-success/15 text-success border-success/30"
                    : "bg-surface-elevated text-text-muted border-border"
                }`}
              >
                {limits[flag] ? "Allowed: " : "Blocked: "}
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`rounded-xl border-2 border-dashed p-6 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          dragOver ? "border-brand-lime bg-brand-lime/10" : "border-border bg-surface"
        }`}
      >
        <div className="flex items-center gap-4">
          <div className="h-11 w-11 rounded-xl bg-brand-lime text-brand-carbon flex items-center justify-center shrink-0">
            <Upload className="w-5 h-5" />
          </div>
          <div>
            <p className="font-display text-sm font-bold">
              {uploading ? "Uploading to Cloudflare R2..." : "Drop files here, paste an image (Ctrl+V), or browse"}
            </p>
            <p className="text-xs text-text-muted">
              Images open the interactive cropper (presets, rotate, flip, WebP compression) before upload.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            value={uploadFolder}
            onChange={(e) => setUploadFolder(e.target.value as MediaFolder)}
            className="rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs"
          >
            {MEDIA_FOLDERS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
          <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold">
            <Upload className="w-3.5 h-3.5" />
            Choose file
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,application/pdf,audio/mpeg,application/json"
              className="sr-only"
              onChange={(e) => {
                if (e.target.files) void handleFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setFolder("all")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
              folder === "all" ? "bg-primary text-primary-foreground border-primary" : "bg-surface border-border text-text-muted"
            }`}
          >
            All
          </button>
          {MEDIA_FOLDERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFolder(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                folder === f.id ? "bg-primary text-primary-foreground border-primary" : "bg-surface border-border text-text-muted"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-text-muted" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search title or tag..."
              className="rounded-xl border border-border bg-surface pl-8 pr-3 py-1.5 text-xs w-48"
            />
          </div>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            className="rounded-xl border border-border bg-surface px-2.5 py-1.5 text-xs"
          >
            <option value="all">All types</option>
            <option value="image">Images</option>
            <option value="video">Videos</option>
            <option value="document">PDFs</option>
            <option value="audio">Audio</option>
            <option value="lottie">Lottie JSON</option>
          </select>
          <div className="flex rounded-xl border border-border bg-surface p-0.5">
            <button
              onClick={() => setView("grid")}
              aria-label="Grid view"
              className={`p-1.5 rounded-lg ${view === "grid" ? "bg-surface-elevated text-text-primary" : "text-text-muted"}`}
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setView("list")}
              aria-label="List view"
              className={`p-1.5 rounded-lg ${view === "list" ? "bg-surface-elevated text-text-primary" : "text-text-muted"}`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Assets Grid / List */}
      {!items.length ? (
        <div className="rounded-xl border border-border bg-surface p-12 text-center text-xs text-text-muted">
          No assets found. Drop an image, video, PDF, or Lottie JSON above to upload to Cloudflare R2.
        </div>
      ) : view === "grid" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {items.map((item) => (
            <div
              key={item.id}
              onClick={() => openInspector(item)}
              className="rounded-xl border border-border bg-surface overflow-hidden cursor-pointer hover:border-brand-lime transition-colors"
            >
              <div className="aspect-video bg-[#111111] flex items-center justify-center overflow-hidden">
                {item.kind === "image" ? (
                  <img src={item.url} alt={item.alt || item.title} className="w-full h-full object-cover" />
                ) : item.kind === "video" ? (
                  <Film className="w-8 h-8 text-brand-lavender" />
                ) : item.kind === "document" ? (
                  <FileText className="w-8 h-8 text-brand-lime" />
                ) : item.kind === "audio" ? (
                  <Music className="w-8 h-8 text-brand-lavender" />
                ) : (
                  <Braces className="w-8 h-8 text-brand-lime" />
                )}
              </div>
              <div className="p-3.5 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold truncate">{item.title}</p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      copyText(item.id, item.url, "Asset URL");
                    }}
                    className="text-text-muted hover:text-text-primary shrink-0"
                    title="Copy URL"
                  >
                    {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <p className="text-[11px] font-mono text-text-muted">
                  {item.folder} &middot; {item.ext.toUpperCase()} &middot; {formatBytes(item.sizeBytes)}
                  {item.width && item.height ? ` · ${item.width}×${item.height}` : ""}
                </p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-surface overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-text-muted">
                <th className="py-2.5 px-4">Asset</th>
                <th className="py-2.5 px-4">Folder</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">Size</th>
                <th className="py-2.5 px-4">Uploaded</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-surface-elevated cursor-pointer" onClick={() => openInspector(item)}>
                  <td className="py-3 px-4 font-semibold">{item.title}</td>
                  <td className="py-3 px-4 font-mono text-text-muted">{item.folder}</td>
                  <td className="py-3 px-4 font-mono">{item.ext.toUpperCase()}</td>
                  <td className="py-3 px-4 font-mono">{formatBytes(item.sizeBytes)}</td>
                  <td className="py-3 px-4 text-text-muted">{formatRelativeTime(item.createdAt)}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        copyText(item.id, item.url, "URL");
                      }}
                      className="px-2.5 py-1 rounded-lg border border-border hover:bg-surface"
                    >
                      Copy URL
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Slide-over Inspector */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/60 flex justify-end">
          <div className="w-full max-w-md h-full bg-surface border-l border-border p-6 overflow-y-auto space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Asset details</h2>
              <button onClick={() => setSelected(null)} className="p-2 rounded-lg border border-border text-text-muted">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl border border-border bg-[#111111] overflow-hidden flex items-center justify-center min-h-[180px]">
              {selected.kind === "image" ? (
                <img src={selected.url} alt={selected.alt || selected.title} className="max-h-64 w-full object-contain" />
              ) : selected.kind === "video" ? (
                <video src={selected.url} controls className="max-h-64 w-full" />
              ) : selected.kind === "audio" ? (
                <audio src={selected.url} controls className="w-full p-4" />
              ) : (
                <a
                  href={selected.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-lime text-brand-carbon text-xs font-semibold"
                >
                  Open {selected.ext.toUpperCase()} <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => copyText(selected.id, selected.url, "CDN URL")}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold"
              >
                <Copy className="w-3.5 h-3.5" /> Copy URL
              </button>
              <button
                type="button"
                onClick={() =>
                  copyText(`${selected.id}-md`, `![${selected.alt || selected.title}](${selected.url})`, "Markdown")
                }
                className="px-3 py-2 rounded-xl border border-border bg-surface-elevated text-xs font-semibold"
              >
                Markdown
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-medium">Title</label>
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2"
                />
              </div>
              <div className="space-y-1">
                <label className="font-medium">Alt text</label>
                <input
                  value={editAlt}
                  onChange={(e) => setEditAlt(e.target.value)}
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2"
                />
              </div>
              <div className="space-y-1">
                <label className="font-medium">Folder</label>
                <select
                  value={editFolder}
                  onChange={(e) => setEditFolder(e.target.value as MediaFolder)}
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2"
                >
                  {MEDIA_FOLDERS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium">Tags</label>
                <input
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2"
                />
              </div>
            </div>

            <div className="rounded-xl border border-border bg-surface-elevated p-4 space-y-1.5 text-[11px] font-mono text-text-muted">
              <p>Key: <span className="text-text-primary break-all">{selected.key}</span></p>
              <p>MIME: <span className="text-text-primary">{selected.mimeType}</span></p>
              <p>Size: <span className="text-text-primary">{formatBytes(selected.sizeBytes)}</span></p>
              {selected.width && selected.height && (
                <p>Dimensions: <span className="text-text-primary">{selected.width}&times;{selected.height}px</span></p>
              )}
              <p>SHA-256: <span className="text-text-primary">{selected.sha256.slice(0, 16)}&hellip;</span></p>
              <p>By: <span className="text-text-primary">{selected.uploadedByEmail}</span></p>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => deleteAsset(selected)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-danger/40 text-danger text-xs font-semibold hover:bg-danger/10"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete from R2
              </button>
              <button
                type="button"
                onClick={saveMetadata}
                className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold"
              >
                Save changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cropper Modal */}
      {cropFile && (
        <ImageCropperModal
          file={cropFile}
          defaultFolder={uploadFolder}
          defaultPresetId={uploadFolder === "wallet" ? "wallet_card" : uploadFolder === "avatars" ? "square" : "banner_16_9"}
          onCancel={() => setCropFile(null)}
          onUploaded={async () => {
            setCropFile(null);
            await load();
          }}
        />
      )}
    </div>
  );
}
