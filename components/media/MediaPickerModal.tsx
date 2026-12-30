"use client";

import React, { useEffect, useState } from "react";
import { X, Upload, Search, FileText, Film, Music, Braces, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/apiFetch";
import {
  formatBytes,
  type MediaAssetRecord,
  type MediaFolder,
  type MediaLimitsConfig,
} from "@/lib/media/config";
import { ImageCropperModal } from "./ImageCropperModal";

interface MediaPickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (asset: MediaAssetRecord) => void;
  defaultFolder?: MediaFolder;
  defaultPresetId?: string;
  acceptKinds?: Array<"image" | "video" | "document" | "audio" | "lottie">;
  title?: string;
}

export function MediaPickerModal({
  open,
  onClose,
  onSelect,
  defaultFolder = "general",
  defaultPresetId = "banner_16_9",
  acceptKinds = ["image"],
  title = "Select or upload media",
}: MediaPickerModalProps) {
  const [items, setItems] = useState<MediaAssetRecord[]>([]);
  const [limits, setLimits] = useState<MediaLimitsConfig | null>(null);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"library" | "upload">("library");
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = async () => {
    try {
      const res = await apiFetch<{ data: MediaAssetRecord[]; limits: MediaLimitsConfig }>(
        `/api/media?q=${encodeURIComponent(q)}`
      );
      setItems((res.data || []).filter((x) => acceptKinds.includes(x.kind)));
      setLimits(res.limits || null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load media library");
    }
  };

  useEffect(() => {
    if (open) load();
  }, [open]);

  if (!open) return null;

  const acceptMime = [
    acceptKinds.includes("image") ? "image/jpeg,image/png,image/webp,image/gif" : "",
    acceptKinds.includes("video") ? "video/mp4,video/webm" : "",
    acceptKinds.includes("document") ? "application/pdf" : "",
    acceptKinds.includes("audio") ? "audio/mpeg" : "",
    acceptKinds.includes("lottie") ? "application/json" : "",
  ]
    .filter(Boolean)
    .join(",");

  const handlePickedFile = async (file: File) => {
    if (file.type.startsWith("image/") && file.type !== "image/gif") {
      setCropFile(file);
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", defaultFolder);
      fd.append("title", file.name.replace(/\.[^.]+$/, ""));
      const res = await fetch("/api/media/upload", {
        method: "POST",
        credentials: "same-origin",
        body: fd,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Upload failed");
      toast.success("Uploaded to Cloudflare R2");
      onSelect(json.data as MediaAssetRecord);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  if (cropFile) {
    return (
      <ImageCropperModal
        file={cropFile}
        defaultFolder={defaultFolder}
        defaultPresetId={defaultPresetId}
        onCancel={() => setCropFile(null)}
        onUploaded={(asset) => {
          setCropFile(null);
          onSelect(asset);
          onClose();
        }}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[85vh] rounded-xl border border-border bg-surface text-text-primary flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div>
            <h2 className="font-display text-lg font-bold">{title}</h2>
            <p className="text-xs text-text-muted">
              Cloudflare R2 &middot; Folder:{" "}
              <span className="font-mono text-text-primary">{defaultFolder}</span>
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg border border-border text-text-muted hover:text-text-primary">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 px-6 py-3 border-b border-border">
          <div className="flex gap-1 p-1 rounded-xl border border-border bg-surface-elevated text-xs">
            <button
              type="button"
              onClick={() => setTab("library")}
              className={`px-3 py-1.5 rounded-lg font-semibold ${
                tab === "library" ? "bg-primary text-primary-foreground" : "text-text-muted"
              }`}
            >
              Library ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("upload")}
              className={`px-3 py-1.5 rounded-lg font-semibold ${
                tab === "upload" ? "bg-primary text-primary-foreground" : "text-text-muted"
              }`}
            >
              Upload &amp; crop
            </button>
          </div>

          {tab === "library" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                load();
              }}
              className="flex items-center gap-2 flex-1 max-w-xs"
            >
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-text-muted" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search assets..."
                  className="w-full rounded-xl border border-border bg-surface-elevated pl-8 pr-3 py-1.5 text-xs"
                />
              </div>
            </form>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {tab === "upload" ? (
            <label className="flex flex-col items-center justify-center gap-3 min-h-[260px] rounded-xl border-2 border-dashed border-border bg-surface-elevated p-8 cursor-pointer hover:border-brand-lime transition-colors text-center">
              <div className="h-12 w-12 rounded-xl bg-brand-lime text-brand-carbon flex items-center justify-center">
                <Upload className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="font-display text-sm font-bold">
                  {uploading ? "Uploading..." : "Click to pick a file (images open the cropper)"}
                </p>
                <p className="text-xs text-text-muted">
                  Allowed: {acceptKinds.join(", ")}
                  {limits ? ` · Max image ${limits.maxImageMb} MB, video ${limits.maxVideoMb} MB, PDF ${limits.maxDocumentMb} MB` : ""}
                </p>
              </div>
              <input
                type="file"
                accept={acceptMime}
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handlePickedFile(f);
                  e.target.value = "";
                }}
              />
            </label>
          ) : !items.length ? (
            <div className="p-8 text-center rounded-xl border border-border bg-surface-elevated text-xs text-text-muted">
              No matching assets yet. Switch to <strong>Upload &amp; crop</strong> to add your first file.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect(item);
                    onClose();
                  }}
                  className="group text-left rounded-xl border border-border bg-surface-elevated overflow-hidden hover:border-brand-lime transition-colors"
                >
                  <div className="aspect-video bg-[#111111] flex items-center justify-center overflow-hidden">
                    {item.kind === "image" ? (
                      <img src={item.url} alt={item.alt || item.title} className="w-full h-full object-cover" />
                    ) : item.kind === "video" ? (
                      <Film className="w-7 h-7 text-brand-lavender" />
                    ) : item.kind === "document" ? (
                      <FileText className="w-7 h-7 text-brand-lime" />
                    ) : item.kind === "audio" ? (
                      <Music className="w-7 h-7 text-brand-lavender" />
                    ) : (
                      <Braces className="w-7 h-7 text-brand-lime" />
                    )}
                  </div>
                  <div className="p-2.5 space-y-0.5">
                    <p className="text-xs font-semibold truncate flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-success opacity-0 group-hover:opacity-100 shrink-0" />
                      <span className="truncate">{item.title}</span>
                    </p>
                    <p className="text-[10px] font-mono text-text-muted">
                      {item.ext.toUpperCase()} &middot; {formatBytes(item.sizeBytes)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
