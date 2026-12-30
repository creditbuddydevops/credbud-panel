import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import {
  MEDIA_FOLDERS,
  type MediaAssetRecord,
  type MediaFolder,
} from "@/lib/media/config";
import { getMediaLimitsConfig } from "@/lib/media/serverConfig";
import {
  buildMediaKey,
  isR2Configured,
  putR2Object,
  resolvePublicMediaUrl,
} from "@/lib/media/r2";
import { detectSafeFileType, validateAgainstLimits } from "@/lib/media/validation";
import {
  checkRateLimit,
  safeErrorMessage,
  sanitizeText,
  writeAuditLog,
} from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_FOLDER_IDS = new Set<string>(MEDIA_FOLDERS.map((f) => f.id));

export async function POST(req: NextRequest) {
  const auth = await requirePermission("control:write", req);
  if (auth.response) return auth.response;

  const rl = checkRateLimit(`media-upload:${auth.session.uid}`, 40, 10 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Upload rate limit reached. Wait a few minutes and retry." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  if (!isR2Configured()) {
    return NextResponse.json(
      {
        error:
          "Cloudflare R2 is not configured yet. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME in .env.local.",
        code: "R2_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Attach a file to upload." }, { status: 400 });
    }

    const rawFolder = String(form.get("folder") || "general").toLowerCase().trim();
    const folder: MediaFolder = ALLOWED_FOLDER_IDS.has(rawFolder)
      ? (rawFolder as MediaFolder)
      : "general";
    const title = sanitizeText(String(form.get("title") || file.name.replace(/\.[^.]+$/, "")), 120) || "Untitled asset";
    const alt = sanitizeText(String(form.get("alt") || ""), 220);
    const rawTags = String(form.get("tags") || "");
    const tags = Array.from(
      new Set(
        rawTags
          .split(",")
          .map((t) => sanitizeText(t.toLowerCase(), 24))
          .filter(Boolean)
      )
    ).slice(0, 10);

    const widthVal = Number(form.get("width") || 0);
    const heightVal = Number(form.get("height") || 0);
    const width = Number.isFinite(widthVal) && widthVal > 0 && widthVal <= 16000 ? Math.trunc(widthVal) : null;
    const height = Number.isFinite(heightVal) && heightVal > 0 && heightVal <= 16000 ? Math.trunc(heightVal) : null;

    const limits = await getMediaLimitsConfig();

    // Early size ceiling before reading full buffer into memory
    const absoluteMaxBytes = Math.max(limits.maxImageMb, limits.maxVideoMb, limits.maxDocumentMb, limits.maxAudioMb) * 1024 * 1024;
    if (file.size <= 0) {
      return NextResponse.json({ error: "File is empty." }, { status: 400 });
    }
    if (file.size > absoluteMaxBytes) {
      return NextResponse.json(
        { error: `File exceeds the maximum server limit (${Math.round(absoluteMaxBytes / 1024 / 1024)} MB).` },
        { status: 413 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detected = detectSafeFileType(buffer, file.type || "");
    if (!detected) {
      return NextResponse.json(
        {
          error:
            "Unsupported or unsafe file format. Allowed: JPEG, PNG, WebP, GIF, MP4, WebM, PDF, MP3, and Lottie JSON (SVG/HTML/scripts are blocked).",
        },
        { status: 400 }
      );
    }

    const limitCheck = validateAgainstLimits(detected, buffer.length, limits);
    if (!limitCheck.ok) {
      return NextResponse.json({ error: limitCheck.error }, { status: 413 });
    }

    if (
      detected.kind === "image" &&
      ((width && width > limits.maxImageWidthPx) || (height && height > limits.maxImageHeightPx))
    ) {
      return NextResponse.json(
        {
          error: `Image dimensions exceed the ${limits.maxImageWidthPx}×${limits.maxImageHeightPx}px limit. Use the crop/resize tool first.`,
        },
        { status: 400 }
      );
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const db = adminDb();

    // Check total storage quota against tracked assets
    const allSnap = await db.collection("media_assets").select("sizeBytes", "sha256", "key", "url").get();
    let totalBytesUsed = 0;
    const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
    for (const d of allSnap.docs) {
      totalBytesUsed += Number(d.data()?.sizeBytes || 0);
    }
    const quotaBytes = limits.totalQuotaGb * 1024 * 1024 * 1024;
    if (totalBytesUsed + buffer.length > quotaBytes) {
      return NextResponse.json(
        {
          error: `Storage quota exceeded (${limits.totalQuotaGb} GB cap). Delete unused assets or raise the quota in Media Limits.`,
        },
        { status: 507 }
      );
    }

    const key = buildMediaKey(folder, detected.ext);
    await putR2Object({
      key,
      body: buffer,
      contentType: detected.mimeType,
      disposition: detected.disposition,
      safeOriginalName: `${title}.${detected.ext}`,
    });

    const url = resolvePublicMediaUrl(key);
    const now = new Date().toISOString();
    const record: Omit<MediaAssetRecord, "id"> = {
      key,
      url,
      originalName: sanitizeText(file.name, 140),
      title,
      alt,
      folder,
      kind: detected.kind,
      mimeType: detected.mimeType,
      ext: detected.ext,
      sizeBytes: buffer.length,
      width,
      height,
      sha256,
      tags,
      uploadedByUid: auth.session.uid,
      uploadedByEmail: auth.session.email,
      createdAt: now,
      updatedAt: now,
    };

    const ref = await db.collection("media_assets").add(record);

    await writeAuditLog({
      actor: auth.session,
      action: "media.upload",
      target: `media_assets/${ref.id}`,
      summary: `Uploaded ${detected.kind} '${title}' (${(buffer.length / 1024).toFixed(1)} KB) to R2 folder '${folder}'`,
      after: { key, kind: detected.kind, mimeType: detected.mimeType, sizeBytes: buffer.length, folder },
      req,
    });

    return NextResponse.json({ data: { id: ref.id, ...record } }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Upload to Cloudflare R2 failed") },
      { status: 500 }
    );
  }
}
