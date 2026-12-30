"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  X,
  RotateCcw,
  RotateCw,
  FlipHorizontal,
  FlipVertical,
  Grid3x3,
  Upload,
  ZoomIn,
  ZoomOut,
  Check,
} from "lucide-react";
import { toast } from "sonner";
import {
  CROP_PRESETS,
  MEDIA_FOLDERS,
  formatBytes,
  type MediaAssetRecord,
  type MediaFolder,
} from "@/lib/media/config";

interface ImageCropperModalProps {
  file: File;
  defaultFolder?: MediaFolder;
  defaultPresetId?: string;
  onCancel: () => void;
  onUploaded: (asset: MediaAssetRecord) => void;
}

type OutputFormat = "image/webp" | "image/jpeg" | "image/png";

const MAX_DIM_OPTIONS = [
  { label: "800px", value: 800 },
  { label: "1200px", value: 1200 },
  { label: "1920px", value: 1920 },
  { label: "Original", value: 0 },
];

export function ImageCropperModal({
  file,
  defaultFolder = "general",
  defaultPresetId = "banner_16_9",
  onCancel,
  onUploaded,
}: ImageCropperModalProps) {
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [presetId, setPresetId] = useState(defaultPresetId);
  const [zoom, setZoom] = useState(1);
  const [rotation90, setRotation90] = useState(0); // 0, 90, 180, 270
  const [straighten, setStraighten] = useState(0); // -15..15
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });

  const [format, setFormat] = useState<OutputFormat>("image/webp");
  const [quality, setQuality] = useState(85);
  const [maxDim, setMaxDim] = useState(1200);
  const [folder, setFolder] = useState<MediaFolder>(defaultFolder);
  const [title, setTitle] = useState(file.name.replace(/\.[^.]+$/, ""));
  const [alt, setAlt] = useState("");
  const [tags, setTags] = useState("");

  const [previewDims, setPreviewDims] = useState({ w: 0, h: 0 });
  const [estimatedBytes, setEstimatedBytes] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  const preset = CROP_PRESETS.find((p) => p.id === presetId) || CROP_PRESETS[1];

  useEffect(() => {
    let active = true;
    let loaded = false;
    let revoked = false;
    const objectUrl = URL.createObjectURL(file);
    const revoke = () => {
      if (!revoked) {
        revoked = true;
        URL.revokeObjectURL(objectUrl);
      }
    };

    setImgEl(null);
    const img = new Image();
    img.onload = () => {
      loaded = true;
      if (!active) {
        revoke();
        return;
      }
      setImgEl(img);
    };
    img.onerror = () => {
      loaded = true;
      revoke();
      if (!active) return;
      toast.error("Could not decode image file");
      onCancelRef.current();
    };
    img.src = objectUrl;

    return () => {
      active = false;
      if (loaded || img.complete) {
        revoke();
      } else {
        // Defer revoking until the in-flight load settles (avoids ERR_FILE_NOT_FOUND in Strict Mode / Fast Refresh)
        img.onload = revoke;
        img.onerror = revoke;
      }
    };
  }, [file]);

  // Compute logical viewport dimensions fitting inside 560x360
  const getCropBox = useCallback(() => {
    const maxW = 540;
    const maxH = 360;
    const imgRatio = imgEl ? imgEl.naturalWidth / Math.max(1, imgEl.naturalHeight) : 16 / 9;
    const ratio = preset.ratio ?? imgRatio;
    let w = maxW;
    let h = w / ratio;
    if (h > maxH) {
      h = maxH;
      w = h * ratio;
    }
    return { w: Math.round(w), h: Math.round(h), ratio };
  }, [imgEl, preset.ratio]);

  // Render helper shared by both interactive preview and final export canvas
  const renderToCanvas = useCallback(
    (canvas: HTMLCanvasElement, targetW: number, targetH: number, boxW: number, boxH: number) => {
      if (!imgEl) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      canvas.width = targetW;
      canvas.height = targetH;
      ctx.save();
      ctx.clearRect(0, 0, targetW, targetH);

      if (format === "image/jpeg") {
        ctx.fillStyle = "#181818";
        ctx.fillRect(0, 0, targetW, targetH);
      }

      const scaleFactor = targetW / boxW;
      const rad = ((rotation90 + straighten) * Math.PI) / 180;
      const absCos = Math.abs(Math.cos(rad));
      const absSin = Math.abs(Math.sin(rad));

      // Minimum cover scale so rotated image fills crop box cleanly
      const rotW = imgEl.naturalWidth * absCos + imgEl.naturalHeight * absSin;
      const rotH = imgEl.naturalWidth * absSin + imgEl.naturalHeight * absCos;
      const coverScale = Math.max(boxW / Math.max(1, rotW), boxH / Math.max(1, rotH));
      const finalScale = coverScale * zoom * scaleFactor;

      ctx.translate(targetW / 2 + offset.x * scaleFactor, targetH / 2 + offset.y * scaleFactor);
      ctx.rotate(rad);
      ctx.scale(flipH ? -finalScale : finalScale, flipV ? -finalScale : finalScale);
      ctx.drawImage(imgEl, -imgEl.naturalWidth / 2, -imgEl.naturalHeight / 2);
      ctx.restore();
    },
    [imgEl, format, rotation90, straighten, zoom, offset.x, offset.y, flipH, flipV]
  );

  // Paint interactive preview canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !imgEl) return;
    const box = getCropBox();
    renderToCanvas(canvas, box.w, box.h, box.w, box.h);

    if (showGrid) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.save();
        ctx.strokeStyle = "rgba(255,255,255,0.4)";
        ctx.lineWidth = 1;
        for (let i = 1; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo((box.w / 3) * i, 0);
          ctx.lineTo((box.w / 3) * i, box.h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, (box.h / 3) * i);
          ctx.lineTo(box.w, (box.h / 3) * i);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }, [imgEl, getCropBox, renderToCanvas, showGrid]);

  // Compute target export pixel dimensions & debounced blob size estimate
  const getExportDims = useCallback(() => {
    const box = getCropBox();
    if (!imgEl) return { w: box.w, h: box.h, boxW: box.w, boxH: box.h };
    const ratio = box.w / Math.max(1, box.h);
    let outW = imgEl.naturalWidth;
    let outH = Math.round(outW / ratio);
    if (outH > imgEl.naturalHeight) {
      outH = imgEl.naturalHeight;
      outW = Math.round(outH * ratio);
    }
    outW = Math.max(16, Math.round(outW / Math.max(1, zoom * 0.5)));
    outH = Math.max(16, Math.round(outW / ratio));

    if (maxDim > 0 && Math.max(outW, outH) > maxDim) {
      if (outW >= outH) {
        outW = maxDim;
        outH = Math.round(maxDim / ratio);
      } else {
        outH = maxDim;
        outW = Math.round(maxDim * ratio);
      }
    }
    return { w: Math.max(16, outW), h: Math.max(16, outH), boxW: box.w, boxH: box.h };
  }, [getCropBox, imgEl, maxDim, zoom]);

  useEffect(() => {
    if (!imgEl) return;
    const dims = getExportDims();
    setPreviewDims({ w: dims.w, h: dims.h });

    const timer = setTimeout(() => {
      const offscreen = document.createElement("canvas");
      renderToCanvas(offscreen, dims.w, dims.h, dims.boxW, dims.boxH);
      offscreen.toBlob(
        (blob) => {
          if (blob) setEstimatedBytes(blob.size);
        },
        format,
        format === "image/png" ? undefined : quality / 100
      );
    }, 180);
    return () => clearTimeout(timer);
  }, [imgEl, getExportDims, renderToCanvas, format, quality]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragging) return;
    setOffset({
      x: dragStart.current.ox + (e.clientX - dragStart.current.x),
      y: dragStart.current.oy + (e.clientY - dragStart.current.y),
    });
  };

  const handlePointerUp = () => setDragging(false);

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    setZoom((z) => Number(Math.min(3, Math.max(1, z + delta)).toFixed(2)));
  };

  const handleReset = () => {
    setZoom(1);
    setRotation90(0);
    setStraighten(0);
    setFlipH(false);
    setFlipV(false);
    setOffset({ x: 0, y: 0 });
  };

  const handleUpload = async () => {
    if (!imgEl) return;
    setUploading(true);
    try {
      const dims = getExportDims();
      const offscreen = document.createElement("canvas");
      renderToCanvas(offscreen, dims.w, dims.h, dims.boxW, dims.boxH);

      const blob = await new Promise<Blob | null>((resolve) =>
        offscreen.toBlob(resolve, format, format === "image/png" ? undefined : quality / 100)
      );
      if (!blob) throw new Error("Failed to render cropped image");

      const ext = format === "image/webp" ? "webp" : format === "image/jpeg" ? "jpg" : "png";
      const safeName = `${(title || "cropped").replace(/[^a-zA-Z0-9_-]/g, "_")}.${ext}`;
      const fd = new FormData();
      fd.append("file", new File([blob], safeName, { type: format }));
      fd.append("folder", folder);
      fd.append("title", title.trim() || "Untitled image");
      fd.append("alt", alt.trim());
      fd.append("tags", tags.trim());
      fd.append("width", String(dims.w));
      fd.append("height", String(dims.h));

      const res = await fetch("/api/media/upload", {
        method: "POST",
        credentials: "same-origin",
        body: fd,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Upload failed");
      }

      toast.success(`Uploaded to R2 (${formatBytes(blob.size)})`);
      onUploaded(json.data as MediaAssetRecord);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-5xl rounded-xl border border-border bg-surface text-text-primary overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight">Crop &amp; optimize image</h2>
            <p className="text-xs text-text-muted font-mono">
              Drag to position &middot; Scroll to zoom &middot; Output: {previewDims.w}&times;{previewDims.h}px
              {estimatedBytes !== null ? ` · ~${formatBytes(estimatedBytes)}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close cropper"
            className="p-2 rounded-lg border border-border text-text-muted hover:text-text-primary"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Canvas Stage */}
          <div className="lg:col-span-7 bg-[#111111] p-6 flex flex-col items-center justify-center gap-4 border-b lg:border-b-0 lg:border-r border-border">
            <div className="flex items-center justify-center w-full min-h-[360px] rounded-xl border border-white/10 bg-[#0B0B0B] p-3 overflow-hidden">
              {!imgEl ? (
                <span className="text-xs text-neutral-400">Loading image...</span>
              ) : (
                <canvas
                  ref={previewCanvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onWheel={handleWheel}
                  className={`max-w-full rounded-lg border border-brand-lime/70 ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
                />
              )}
            </div>

            {/* Aspect Ratio Presets */}
            <div className="flex flex-wrap justify-center gap-1.5">
              {CROP_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPresetId(p.id);
                    setOffset({ x: 0, y: 0 });
                  }}
                  title={p.usage}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border transition-colors ${
                    presetId === p.id
                      ? "bg-brand-lime text-brand-carbon border-brand-lime"
                      : "bg-[#1C1C1C] text-neutral-300 border-white/10 hover:border-white/30"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Transform Toolbar */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setRotation90((r) => (r + 270) % 360)}
                title="Rotate left 90°"
                className="p-2 rounded-lg border border-white/10 bg-[#1C1C1C] text-neutral-200 hover:border-white/30"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setRotation90((r) => (r + 90) % 360)}
                title="Rotate right 90°"
                className="p-2 rounded-lg border border-white/10 bg-[#1C1C1C] text-neutral-200 hover:border-white/30"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setFlipH((v) => !v)}
                title="Flip horizontal"
                className={`p-2 rounded-lg border ${
                  flipH ? "bg-brand-lavender text-brand-carbon border-brand-lavender" : "border-white/10 bg-[#1C1C1C] text-neutral-200"
                }`}
              >
                <FlipHorizontal className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setFlipV((v) => !v)}
                title="Flip vertical"
                className={`p-2 rounded-lg border ${
                  flipV ? "bg-brand-lavender text-brand-carbon border-brand-lavender" : "border-white/10 bg-[#1C1C1C] text-neutral-200"
                }`}
              >
                <FlipVertical className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowGrid((g) => !g)}
                title="Toggle rule-of-thirds grid"
                className={`p-2 rounded-lg border ${
                  showGrid ? "bg-brand-lime text-brand-carbon border-brand-lime" : "border-white/10 bg-[#1C1C1C] text-neutral-200"
                }`}
              >
                <Grid3x3 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="px-2.5 py-1.5 rounded-lg border border-white/10 bg-[#1C1C1C] text-neutral-300 text-[11px] font-mono"
              >
                Reset
              </button>
            </div>
          </div>

          {/* Controls Panel */}
          <div className="lg:col-span-5 p-6 space-y-4 text-xs">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="font-medium flex items-center gap-1.5">
                  <ZoomIn className="w-3.5 h-3.5" /> Zoom
                </label>
                <span className="font-mono text-text-muted">{zoom.toFixed(2)}&times;</span>
              </div>
              <div className="flex items-center gap-2">
                <ZoomOut className="w-3.5 h-3.5 text-text-muted" />
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="flex-1 accent-[#D8FF54]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="font-medium">Straighten</label>
                <span className="font-mono text-text-muted">{straighten}&deg;</span>
              </div>
              <input
                type="range"
                min={-15}
                max={15}
                step={0.5}
                value={straighten}
                onChange={(e) => setStraighten(Number(e.target.value))}
                className="w-full accent-[#C575F8]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
              <div className="space-y-1">
                <label className="font-medium">Output format</label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as OutputFormat)}
                  className="w-full rounded-xl border border-border bg-surface-elevated px-2.5 py-2 text-xs font-mono"
                >
                  <option value="image/webp">WebP (best)</option>
                  <option value="image/jpeg">JPEG</option>
                  <option value="image/png">PNG</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium">Max width/height</label>
                <select
                  value={maxDim}
                  onChange={(e) => setMaxDim(Number(e.target.value))}
                  className="w-full rounded-xl border border-border bg-surface-elevated px-2.5 py-2 text-xs font-mono"
                >
                  {MAX_DIM_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {format !== "image/png" && (
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="font-medium">Compression quality</label>
                  <span className="font-mono text-text-muted">{quality}%</span>
                </div>
                <input
                  type="range"
                  min={40}
                  max={100}
                  step={5}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="w-full accent-[#D8FF54]"
                />
              </div>
            )}

            <div className="space-y-3 pt-2 border-t border-border">
              <div className="space-y-1">
                <label className="font-medium">Title</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-medium">Folder</label>
                  <select
                    value={folder}
                    onChange={(e) => setFolder(e.target.value as MediaFolder)}
                    className="w-full rounded-xl border border-border bg-surface-elevated px-2.5 py-2 text-xs"
                  >
                    {MEDIA_FOLDERS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-medium">Tags (comma)</label>
                  <input
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    placeholder="diwali, hero"
                    className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="font-medium">Alt text (accessibility)</label>
                <input
                  value={alt}
                  onChange={(e) => setAlt(e.target.value)}
                  placeholder="Describe the image briefly"
                  className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2 rounded-xl border border-border text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={uploading || !imgEl}
                onClick={handleUpload}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50"
              >
                {uploading ? <Upload className="w-3.5 h-3.5 animate-pulse" /> : <Check className="w-3.5 h-3.5" />}
                {uploading ? "Uploading to R2..." : "Crop & upload"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
