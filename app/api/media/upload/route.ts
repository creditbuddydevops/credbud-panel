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
  deleteR2Object,
  isR2Configured,
  putR2Object,
  resolvePublicMediaUrl,
} from "@/lib/media/r2";
import {
  detectSafeFileType,
  parseImageDimensions,
  validateAgainstLimits,
} from "@/lib/media/validation";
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

    // H-04 fix: derive image dimensions strictly from binary file headers (never trust client FormData)
    let width: number | null = null;
    let height: number | null = null;
    if (detected.kind === "image") {
      const dims = parseImageDimensions(buffer, detected.mimeType);
      if (!dims) {
        return NextResponse.json(
          { error: "Unable to verify image dimensions from file header. Re-export the image and retry." },
          { status: 400 }
        );
      }
      if (dims.width > limits.maxImageWidthPx || dims.height > limits.maxImageHeightPx) {
        return NextResponse.json(
          {
            error: `Image dimensions (${dims.width}×${dims.height}px) exceed the ${limits.maxImageWidthPx}×${limits.maxImageHeightPx}px limit. Use the crop/resize tool first.`,
          },
          { status: 400 }
        );
      }
      width = dims.width;
      height = dims.height;
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const db = adminDb();
    const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
    const quotaBytes = limits.totalQuotaGb * 1024 * 1024 * 1024;
    const usageRef = db.collection("media_config").doc("usage");

    // M-05 fix: atomically reserve storage quota inside a Firestore transaction instead of scanning all docs every upload
    const existingUsage = await usageRef.get();
    if (!existingUsage.exists) {
      const seedSnap = await db.collection("media_assets").select("sizeBytes").get();
      let seedBytes = 0;
      for (const d of seedSnap.docs) seedBytes += Number(d.data()?.sizeBytes || 0);
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(usageRef);
        if (!snap.exists) {
          tx.set(usageRef, { totalBytesUsed: seedBytes, initializedAt: new Date().toISOString() });
        }
      });
    }

    const quotaReserved = await db.runTransaction(async (tx) => {
      const snap = await tx.get(usageRef);
      const currentBytes = Math.max(0, Number(snap.data()?.totalBytesUsed || 0));
      if (currentBytes + buffer.length > quotaBytes) {
        return false;
      }
      tx.set(
        usageRef,
        { totalBytesUsed: currentBytes + buffer.length, updatedAt: new Date().toISOString() },
        { merge: true }
      );
      return true;
    });

    if (!quotaReserved) {
      return NextResponse.json(
        {
          error: `Storage quota exceeded (${limits.totalQuotaGb} GB cap). Delete unused assets or raise the quota in Media Limits.`,
        },
        { status: 507 }
      );
    }

    const releaseReservedQuota = async () => {
      await db
        .runTransaction(async (tx) => {
          const snap = await tx.get(usageRef);
          const currentBytes = Math.max(0, Number(snap.data()?.totalBytesUsed || 0));
          tx.set(
            usageRef,
            { totalBytesUsed: Math.max(0, currentBytes - buffer.length), updatedAt: new Date().toISOString() },
            { merge: true }
          );
        })
        .catch(() => {});
    };

    const key = buildMediaKey(folder, detected.ext);
    try {
      await putR2Object({
        key,
        body: buffer,
        contentType: detected.mimeType,
        disposition: detected.disposition,
        safeOriginalName: `${title}.${detected.ext}`,
      });
    } catch (uploadErr) {
      await releaseReservedQuota();
      throw uploadErr;
    }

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

    let ref;
    try {
      ref = await db.collection("media_assets").add(record);
    } catch (dbErr) {
      await deleteR2Object(key).catch(() => {});
      await releaseReservedQuota();
      throw dbErr;
    }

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
