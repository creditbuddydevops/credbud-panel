import crypto from "crypto";
import { NextRequest } from "next/server";
import type { SessionUser } from "./auth";

interface RateBucket {
  timestamps: number[];
}

const rateBuckets = new Map<string, RateBucket>();
const MAX_BUCKETS = 10_000;

export function getClientIp(req: NextRequest): string {
  // M-02 fix: only trust platform forwarding headers when the runtime or TRUST_PROXY_PLATFORM explicitly confirms the proxy
  const platform = (process.env.TRUST_PROXY_PLATFORM || "").toLowerCase();
  const trustProxy = process.env.TRUST_PROXY === "true";

  if (process.env.VERCEL === "1" || platform === "vercel" || trustProxy) {
    const vercelIp = req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
    if (vercelIp) return vercelIp.slice(0, 64);
  }

  if (platform === "cloudflare" || trustProxy) {
    const cfIp = req.headers.get("cf-connecting-ip")?.trim();
    if (cfIp) return cfIp.slice(0, 64);
  }

  if (trustProxy || platform === "proxy") {
    const realIp = req.headers.get("x-real-ip")?.trim();
    if (realIp) return realIp.slice(0, 64);
    const fwd = req.headers.get("x-forwarded-for");
    if (fwd) {
      const hops = fwd.split(",").map((s) => s.trim()).filter(Boolean);
      const lastHop = hops[hops.length - 1];
      if (lastHop) return lastHop.slice(0, 64);
    }
  }

  return (req as unknown as { ip?: string }).ip?.slice(0, 64) || "unknown";
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;

  if (rateBuckets.size > MAX_BUCKETS) {
    for (const [bucketKey, bucket] of Array.from(rateBuckets.entries())) {
      const fresh = bucket.timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        rateBuckets.delete(bucketKey);
      } else {
        bucket.timestamps = fresh;
      }
    }
  }

  const existing = rateBuckets.get(key);
  const timestamps = existing ? existing.timestamps.filter((t) => t > cutoff) : [];

  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(key, { timestamps });
    return { allowed: false, retryAfterSec };
  }

  timestamps.push(now);
  rateBuckets.set(key, { timestamps });
  return { allowed: true, retryAfterSec: 0 };
}

export function verifySameOrigin(req: NextRequest): boolean {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }

  const expectedHosts = new Set<string>();
  const hostHeader = req.headers.get("host")?.toLowerCase();
  if (hostHeader) expectedHosts.add(hostHeader);
  if (req.nextUrl.host) expectedHosts.add(req.nextUrl.host.toLowerCase());

  // M-01 fix: only trust X-Forwarded-Host when explicitly behind a trusted reverse proxy
  if (process.env.TRUST_PROXY === "true") {
    const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim().toLowerCase();
    if (forwardedHost) expectedHosts.add(forwardedHost);
  }

  const configuredUrl = process.env.NEXT_PUBLIC_DASHBOARD_URL;
  if (configuredUrl) {
    try {
      expectedHosts.add(new URL(configuredUrl).host.toLowerCase());
    } catch {
      // ignore malformed env URL
    }
  }

  const origin = req.headers.get("origin");
  if (origin) {
    try {
      const parsed = new URL(origin);
      return expectedHosts.has(parsed.host.toLowerCase());
    } catch {
      return false;
    }
  }

  const referer = req.headers.get("referer");
  if (referer) {
    try {
      const parsed = new URL(referer);
      return expectedHosts.has(parsed.host.toLowerCase());
    } catch {
      return false;
    }
  }

  // Reject state-changing requests lacking Origin & Referer unless browser explicitly attests same-origin
  return req.headers.get("sec-fetch-site") === "same-origin";
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function safeUrl(value: string | undefined | null): boolean {
  if (!value || value.trim() === "") return true;
  const trimmed = value.trim();
  if (trimmed.startsWith("/")) {
    return /^\/(?!\/|\\)[^\u0000-\u001F\u007F\\]*$/.test(trimmed);
  }
  if (trimmed.startsWith("creditbuddy://")) {
    return /^[a-zA-Z0-9:/_?=&.-]+$/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    // M-08 fix: disallow cleartext http:// external URLs
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function safeRouteOrUrl(value: string | undefined | null): boolean {
  if (!value || value.trim() === "") return true;
  const trimmed = value.trim();
  if (/^(home|borrow|earn|learn|profile|transactions|wallet|support|settings)$/i.test(trimmed)) {
    return true;
  }
  return safeUrl(trimmed);
}

export function sanitizeText(value: string, maxLength: number): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLength);
}

export function sanitizeDocId(id: string): string | null {
  const clean = id.trim();
  if (!clean || clean.length > 128) return null;
  if (!/^[a-zA-Z0-9_-]+$/.test(clean)) return null;
  return clean;
}

export function safeErrorMessage(err: unknown, fallback = "Internal server error"): string {
  if (process.env.NODE_ENV !== "production" && err instanceof Error) {
    return err.message.slice(0, 240);
  }
  return fallback;
}

export interface AuditEntryInput {
  actor: Pick<SessionUser, "uid" | "email" | "role">;
  action: string;
  target: string;
  summary?: string;
  before?: unknown;
  after?: unknown;
  req?: NextRequest;
}

function redactSecrets(val: unknown, depth = 0): unknown {
  if (depth > 4 || val === null || val === undefined) return val;
  if (typeof val === "string") return val.length > 1000 ? `${val.slice(0, 1000)}…` : val;
  if (typeof val !== "object") return val;
  if (Array.isArray(val)) return val.slice(0, 30).map((item) => redactSecrets(item, depth + 1));

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    if (/secret|password|token|privateKey|apiKey|otp/i.test(k)) {
      out[k] = "[REDACTED]";
    } else {
      out[k] = redactSecrets(v, depth + 1);
    }
  }
  return out;
}

export async function writeAuditLog(entry: AuditEntryInput): Promise<void> {
  try {
    const { adminDb } = await import("./firebaseAdmin");
    const db = adminDb();
    await db.collection("admin_audit").add({
      actorUid: entry.actor.uid,
      actorEmail: entry.actor.email,
      actorRole: entry.actor.role,
      action: sanitizeText(entry.action, 80),
      target: sanitizeText(entry.target, 160),
      summary: entry.summary ? sanitizeText(entry.summary, 300) : null,
      before: entry.before !== undefined ? redactSecrets(entry.before) : null,
      after: entry.after !== undefined ? redactSecrets(entry.after) : null,
      ip: entry.req ? getClientIp(entry.req) : "server",
      userAgent: entry.req ? (entry.req.headers.get("user-agent") || "").slice(0, 200) : "server",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[audit][CRITICAL] Failed to persist audit entry:", {
      action: entry.action,
      target: entry.target,
      actorUid: entry.actor.uid,
      reason: err instanceof Error ? err.message.slice(0, 120) : "unknown",
    });
  }
}

export function csvCell(value: unknown): string {
  const str = String(value ?? "");
  // Prevent CSV formula injection
  const guarded = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${guarded.replace(/"/g, '""')}"`;
}
