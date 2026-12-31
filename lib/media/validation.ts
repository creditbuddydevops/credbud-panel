import type { MediaKind, MediaLimitsConfig } from "./config";

export interface DetectedFileType {
  kind: MediaKind;
  mimeType: string;
  ext: string;
  disposition: "inline" | "attachment";
}

/**
 * Validates file type strictly using binary magic-byte signatures rather than trusting
 * browser MIME headers or filename extensions. SVG/HTML/executables are explicitly rejected
 * to eliminate stored XSS and script execution risk.
 */
export function detectSafeFileType(buf: Buffer, declaredMime = ""): DetectedFileType | null {
  if (!buf || buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { kind: "image", mimeType: "image/jpeg", ext: "jpg", disposition: "inline" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { kind: "image", mimeType: "image/png", ext: "png", disposition: "inline" };
  }

  // GIF: GIF87a / GIF89a
  const gifSig = buf.subarray(0, 6).toString("ascii");
  if (gifSig === "GIF87a" || gifSig === "GIF89a") {
    return { kind: "image", mimeType: "image/gif", ext: "gif", disposition: "inline" };
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { kind: "image", mimeType: "image/webp", ext: "webp", disposition: "inline" };
  }

  // PDF: %PDF-
  if (buf.subarray(0, 5).toString("ascii") === "%PDF-") {
    return { kind: "document", mimeType: "application/pdf", ext: "pdf", disposition: "attachment" };
  }

  // MP4: ....ftyp
  if (buf.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buf.subarray(8, 12).toString("ascii").toLowerCase();
    if (["isom", "iso2", "mp41", "mp42", "avc1", "m4v ", "qt  ", "dash"].some((b) => brand.startsWith(b.trim()))) {
      return { kind: "video", mimeType: "video/mp4", ext: "mp4", disposition: "inline" };
    }
  }

  // WebM / Matroska: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { kind: "video", mimeType: "video/webm", ext: "webm", disposition: "inline" };
  }

  // MP3: ID3 tag or MPEG frame sync
  if (
    buf.subarray(0, 3).toString("ascii") === "ID3" ||
    (buf[0] === 0xff && (buf[1] === 0xfb || buf[1] === 0xf3 || buf[1] === 0xf2))
  ) {
    return { kind: "audio", mimeType: "audio/mpeg", ext: "mp3", disposition: "inline" };
  }

  // Lottie JSON (only when explicitly declared as JSON, strictly parsed and validated)
  if (declaredMime.toLowerCase().includes("json")) {
    const text = buf.toString("utf8").trim();
    if (text.startsWith("{") && text.endsWith("}")) {
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>;
        if (
          typeof parsed.v === "string" &&
          Array.isArray(parsed.layers) &&
          typeof parsed.w === "number" &&
          typeof parsed.h === "number"
        ) {
          return { kind: "lottie", mimeType: "application/json", ext: "json", disposition: "attachment" };
        }
      } catch {
        return null;
      }
    }
  }

  return null;
}

export function validateAgainstLimits(
  detected: DetectedFileType,
  sizeBytes: number,
  limits: MediaLimitsConfig
): { ok: true } | { ok: false; error: string } {
  if (detected.kind === "image") {
    if (!limits.allowImages) return { ok: false, error: "Image uploads are currently disabled by policy." };
    const max = limits.maxImageMb * 1024 * 1024;
    if (sizeBytes > max) {
      return { ok: false, error: `Image exceeds the ${limits.maxImageMb} MB upload limit.` };
    }
  } else if (detected.kind === "video") {
    if (!limits.allowVideos) return { ok: false, error: "Video uploads are currently disabled by policy." };
    const max = limits.maxVideoMb * 1024 * 1024;
    if (sizeBytes > max) {
      return { ok: false, error: `Video exceeds the ${limits.maxVideoMb} MB upload limit.` };
    }
  } else if (detected.kind === "document") {
    if (!limits.allowDocuments) return { ok: false, error: "PDF document uploads are currently disabled." };
    const max = limits.maxDocumentMb * 1024 * 1024;
    if (sizeBytes > max) {
      return { ok: false, error: `Document exceeds the ${limits.maxDocumentMb} MB upload limit.` };
    }
  } else if (detected.kind === "audio") {
    if (!limits.allowAudio) return { ok: false, error: "Audio uploads are currently disabled." };
    const max = limits.maxAudioMb * 1024 * 1024;
    if (sizeBytes > max) {
      return { ok: false, error: `Audio exceeds the ${limits.maxAudioMb} MB upload limit.` };
    }
  } else if (detected.kind === "lottie") {
    if (!limits.allowLottie) return { ok: false, error: "Lottie JSON uploads are currently disabled." };
    const max = limits.maxLottieKb * 1024;
    if (sizeBytes > max) {
      return { ok: false, error: `Lottie JSON exceeds the ${limits.maxLottieKb} KB upload limit.` };
    }
  }

  return { ok: true };
}

export function isValidMediaKey(key: string): boolean {
  const prefix = (process.env.R2_ROOT_PREFIX || "panel-app").trim().replace(/^\/+|\/+$/g, "");
  const safePrefix = /^[a-z0-9][a-z0-9_-]{0,48}$/i.test(prefix) ? prefix : "panel-app";
  const escaped = safePrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`^${escaped}\\/[a-z0-9_-]+\\/\\d{4}-\\d{2}\\/[a-f0-9-]{36}\\.[a-z0-9]{2,5}$`);
  return re.test(key);
}

/**
 * Parses intrinsic image pixel dimensions strictly from binary container headers
 * (PNG, GIF, JPEG, WebP) so upload limits never trust client-supplied FormData values.
 * Returns null if the header is truncated or unrecognized.
 */
export function parseImageDimensions(
  buf: Buffer,
  mimeType: string
): { width: number; height: number } | null {
  try {
    if (mimeType === "image/png" && buf.length >= 24) {
      if (buf.subarray(12, 16).toString("ascii") !== "IHDR") return null;
      const width = buf.readUInt32BE(16);
      const height = buf.readUInt32BE(20);
      return width > 0 && height > 0 ? { width, height } : null;
    }

    if (mimeType === "image/gif" && buf.length >= 10) {
      const width = buf.readUInt16LE(6);
      const height = buf.readUInt16LE(8);
      return width > 0 && height > 0 ? { width, height } : null;
    }

    if (mimeType === "image/webp" && buf.length >= 30) {
      const chunk = buf.subarray(12, 16).toString("ascii");
      if (chunk === "VP8X") {
        const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
        const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
        return width > 0 && height > 0 ? { width, height } : null;
      }
      if (chunk === "VP8L" && buf.length >= 25 && buf[20] === 0x2f) {
        const bits = buf.readUInt32LE(21);
        const width = (bits & 0x3fff) + 1;
        const height = ((bits >> 14) & 0x3fff) + 1;
        return width > 0 && height > 0 ? { width, height } : null;
      }
      if (chunk === "VP8 " && buf.length >= 30) {
        // Keyframe signature 9D 01 2A at offset 23..25
        if (buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
          const width = buf.readUInt16LE(26) & 0x3fff;
          const height = buf.readUInt16LE(28) & 0x3fff;
          return width > 0 && height > 0 ? { width, height } : null;
        }
      }
      return null;
    }

    if (mimeType === "image/jpeg" && buf.length >= 4) {
      let offset = 2; // Skip FFD8
      while (offset + 4 < buf.length) {
        if (buf[offset] !== 0xff) {
          offset += 1;
          continue;
        }
        while (offset < buf.length && buf[offset] === 0xff) offset += 1;
        if (offset >= buf.length) break;
        const marker = buf[offset];
        offset += 1;

        if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
          continue;
        }
        if (offset + 2 > buf.length) break;
        const segLen = buf.readUInt16BE(offset);
        if (segLen < 2 || offset + segLen > buf.length) break;

        // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
        if (
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf)
        ) {
          if (segLen >= 7) {
            const height = buf.readUInt16BE(offset + 3);
            const width = buf.readUInt16BE(offset + 5);
            return width > 0 && height > 0 ? { width, height } : null;
          }
          return null;
        }
        offset += segLen;
      }
    }

    return null;
  } catch {
    return null;
  }
}
