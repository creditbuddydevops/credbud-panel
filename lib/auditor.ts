import crypto from "crypto";
import { NextRequest } from "next/server";
import type { AdminRole } from "@/types";
import {
  generateTokenHex,
  getIpPrefix,
  hashOtp,
  sha256Hex,
  signMfaCookieValue,
} from "./mfaCrypto";
import { getClientIp, sanitizeText, timingSafeEqualStr } from "./security";

export const MFA_COOKIE_NAME = "__mfa";
export const MFA_SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 3; // 3 days (re-verify 2FA after 3 days)
export const INVITE_TTL_MS = 1000 * 60 * 60 * 48; // 48 hours
export const OTP_TTL_MS = 1000 * 60 * 10; // 10 minutes
export const OTP_COOLDOWN_MS = 30 * 1000;
export const OTP_MAX_ATTEMPTS = 5;

export interface AuditorProfile {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  status: "active" | "invited" | "suspended" | "revoked";
  phone?: string;
  department?: string;
  notes?: string;
  invitedByUid?: string;
  invitedByEmail?: string;
  invitedAt?: string;
  joinedAt?: string;
  lastLoginAt?: string;
  lastSeenAt?: string;
  lastIp?: string;
  lastUserAgent?: string;
  loginCount: number;
  mfaRequired: boolean;
  mfa: {
    enrolled: boolean;
    totpEnabled: boolean;
    emailOtpEnabled: boolean;
    mobileOtpEnabled: boolean;
    backupCodesRemaining: number;
    lastVerifiedAt?: string;
    lastMethod?: string;
  };
  updatedAt: string;
}

export interface AuditorEventInput {
  type: string;
  summary: string;
  ip?: string;
  userAgent?: string;
  method?: string;
}

export async function recordAuditorEvent(uid: string, event: AuditorEventInput): Promise<void> {
  try {
    const { adminDb } = await import("./firebaseAdmin");
    await adminDb()
      .collection("auditor")
      .doc(uid)
      .collection("events")
      .add({
        type: sanitizeText(event.type, 64),
        summary: sanitizeText(event.summary, 260),
        ip: event.ip ? sanitizeText(event.ip, 64) : "server",
        userAgent: event.userAgent ? sanitizeText(event.userAgent, 200) : "server",
        method: event.method || null,
        timestamp: new Date().toISOString(),
      });
  } catch (err) {
    console.error("[auditor] Failed to record event:", err instanceof Error ? err.message : err);
  }
}

export async function getAuditorByUid(uid: string): Promise<AuditorProfile | null> {
  const { adminDb } = await import("./firebaseAdmin");
  const snap = await adminDb().collection("auditor").doc(uid).get();
  if (!snap.exists) return null;
  const d = snap.data() || {};
  return {
    uid: snap.id,
    email: String(d.email || ""),
    displayName: String(d.displayName || d.email || "Member"),
    role: (d.role as AdminRole) || "Viewer",
    status: (d.status as AuditorProfile["status"]) || "active",
    phone: d.phone || "",
    department: d.department || "",
    notes: d.notes || "",
    invitedByUid: d.invitedByUid || "",
    invitedByEmail: d.invitedByEmail || "",
    invitedAt: d.invitedAt || "",
    joinedAt: d.joinedAt || "",
    lastLoginAt: d.lastLoginAt || "",
    lastSeenAt: d.lastSeenAt || "",
    lastIp: d.lastIp || "",
    lastUserAgent: d.lastUserAgent || "",
    loginCount: Number(d.loginCount || 0),
    mfaRequired: d.mfaRequired !== false,
    mfa: {
      enrolled: Boolean(d.mfa?.enrolled),
      totpEnabled: Boolean(d.mfa?.totpEnabled),
      emailOtpEnabled: Boolean(d.mfa?.emailOtpEnabled),
      mobileOtpEnabled: Boolean(d.mfa?.mobileOtpEnabled),
      backupCodesRemaining: Number(d.mfa?.backupCodesRemaining || 0),
      lastVerifiedAt: d.mfa?.lastVerifiedAt || "",
      lastMethod: d.mfa?.lastMethod || "",
    },
    updatedAt: String(d.updatedAt || ""),
  };
}

export async function upsertAuditorOnLogin(params: {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  req: NextRequest;
}): Promise<AuditorProfile> {
  const { adminDb } = await import("./firebaseAdmin");
  const ref = adminDb().collection("auditor").doc(params.uid);
  const snap = await ref.get();
  const now = new Date().toISOString();
  const ip = getClientIp(params.req);
  const ua = (params.req.headers.get("user-agent") || "").slice(0, 200);

  if (snap.exists) {
    const existing = snap.data() || {};
    const update = {
      email: params.email || existing.email || "",
      displayName: existing.displayName || params.displayName || params.email.split("@")[0] || "Admin",
      lastLoginAt: now,
      lastSeenAt: now,
      lastIp: ip,
      lastUserAgent: ua,
      loginCount: Number(existing.loginCount || 0) + 1,
      updatedAt: now,
    };
    await ref.set(update, { merge: true });
    await recordAuditorEvent(params.uid, {
      type: "login.step1",
      summary: "Primary authentication succeeded; awaiting 2-step verification",
      ip,
      userAgent: ua,
    });
    return (await getAuditorByUid(params.uid))!;
  }

  // First-time bootstrap for existing Firebase Auth user with `admin: true` claim
  const docData = {
    uid: params.uid,
    email: params.email,
    displayName: params.displayName || params.email.split("@")[0] || "Admin",
    role: params.role === "Owner" ? "Admin" : params.role,
    status: "active",
    phone: "",
    department: "Core",
    invitedByUid: "bootstrap",
    invitedByEmail: "system",
    invitedAt: now,
    joinedAt: now,
    lastLoginAt: now,
    lastSeenAt: now,
    lastIp: ip,
    lastUserAgent: ua,
    loginCount: 1,
    mfaRequired: true,
    mfa: {
      enrolled: false,
      totpEnabled: false,
      emailOtpEnabled: Boolean(params.email),
      mobileOtpEnabled: false,
      backupCodesRemaining: 0,
    },
    updatedAt: now,
  };
  await ref.set(docData);
  await recordAuditorEvent(params.uid, {
    type: "auditor.bootstrapped",
    summary: `Initial ${docData.role} auditor record created on sign-in`,
    ip,
    userAgent: ua,
  });
  return docData as AuditorProfile;
}

export async function createMfaSession(params: {
  uid: string;
  email: string;
  role: AdminRole;
  method: "totp" | "email" | "mobile" | "backup_code";
  req: NextRequest;
}): Promise<{ cookieValue: string; sessionId: string; expiresAt: string }> {
  const { adminDb } = await import("./firebaseAdmin");
  const sessionId = generateTokenHex(18);
  const nowMs = Date.now();
  const expiresAtIso = new Date(nowMs + MFA_SESSION_TTL_MS).toISOString();
  const ip = getClientIp(params.req);
  const ua = (params.req.headers.get("user-agent") || "").slice(0, 240);

  await adminDb()
    .collection("auditor_sessions")
    .doc(sessionId)
    .set({
      uid: params.uid,
      email: params.email,
      role: params.role,
      method: params.method,
      ip,
      ipPrefix: getIpPrefix(ip),
      userAgent: ua,
      userAgentHash: sha256Hex(ua),
      createdAt: new Date(nowMs).toISOString(),
      lastUsedAt: new Date(nowMs).toISOString(),
      expiresAt: expiresAtIso,
      revoked: false,
    });

  await adminDb()
    .collection("auditor")
    .doc(params.uid)
    .set(
      {
        lastSeenAt: new Date(nowMs).toISOString(),
        lastIp: ip,
        lastUserAgent: ua,
        mfa: {
          enrolled: true,
          lastVerifiedAt: new Date(nowMs).toISOString(),
          lastMethod: params.method,
        },
        updatedAt: new Date(nowMs).toISOString(),
      },
      { merge: true }
    );

  await recordAuditorEvent(params.uid, {
    type: "mfa.verified",
    summary: `2-step verification passed via ${params.method}`,
    ip,
    userAgent: ua,
    method: params.method,
  });

  return {
    sessionId,
    cookieValue: signMfaCookieValue(sessionId),
    expiresAt: expiresAtIso,
  };
}

export async function revokeAllAuditorSessions(uid: string): Promise<number> {
  const { adminDb } = await import("./firebaseAdmin");
  const { deleteCachedByPrefix } = await import("./cache");
  const db = adminDb();
  const snap = await db.collection("auditor_sessions").where("uid", "==", uid).where("revoked", "==", false).get();
  deleteCachedByPrefix("auth:");
  if (snap.empty) return 0;

  const batch = db.batch();
  const now = new Date().toISOString();
  snap.docs.forEach((doc) => {
    batch.set(doc.ref, { revoked: true, revokedAt: now }, { merge: true });
  });
  await batch.commit();
  return snap.size;
}

export async function createOtpChallenge(params: {
  uid: string;
  purpose: "email_2fa" | "mobile_2fa";
  target: string;
}): Promise<{ ok: boolean; code?: string; message?: string }> {
  const { adminDb } = await import("./firebaseAdmin");
  const db = adminDb();
  const keyHash = sha256Hex(`${params.uid}:${params.purpose}`);
  const ref = db.collection("auditor_otps").doc(keyHash);
  const code = crypto.randomInt(100000, 1000000).toString();
  const targetHash = sha256Hex(params.target.toLowerCase().trim());
  const now = Date.now();

  return db.runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    let priorAttempts = 0;
    let windowExpiresAtMs = now + OTP_TTL_MS;

    if (existing.exists) {
      const d = existing.data() || {};
      const sentAt = Number(d.sentAtMs || 0);
      if (now - sentAt < OTP_COOLDOWN_MS) {
        return { ok: false, message: "Wait 30 seconds before requesting another code." };
      }
      const existingExp = Number(d.expiresAtMs || 0);
      if (now < existingExp) {
        // M-04 fix: preserve cumulative attempt count across resends within the same active TTL window
        priorAttempts = Number(d.attempts || 0);
        if (priorAttempts >= OTP_MAX_ATTEMPTS) {
          return {
            ok: false,
            message: "Too many incorrect attempts. Wait for the verification window to expire.",
          };
        }
        windowExpiresAtMs = existingExp;
      }
    }

    tx.set(ref, {
      uid: params.uid,
      purpose: params.purpose,
      targetHash,
      hash: hashOtp(`${params.uid}:${params.purpose}`, code),
      attempts: priorAttempts,
      sentAtMs: now,
      expiresAtMs: windowExpiresAtMs,
    });

    return { ok: true, code };
  });
}

export async function clearOtpChallenge(
  uid: string,
  purpose: "email_2fa" | "mobile_2fa"
): Promise<void> {
  try {
    const { adminDb } = await import("./firebaseAdmin");
    const keyHash = sha256Hex(`${uid}:${purpose}`);
    await adminDb().collection("auditor_otps").doc(keyHash).delete();
  } catch {
    // Ignore cleanup errors
  }
}

export async function verifyOtpChallenge(params: {
  uid: string;
  purpose: "email_2fa" | "mobile_2fa";
  code: string;
  expectedTarget?: string;
}): Promise<{ valid: boolean; message: string; targetHash?: string }> {
  const { adminDb } = await import("./firebaseAdmin");
  const db = adminDb();
  const keyHash = sha256Hex(`${params.uid}:${params.purpose}`);
  const ref = db.collection("auditor_otps").doc(keyHash);
  const candidate = hashOtp(`${params.uid}:${params.purpose}`, params.code);
  const expectedTargetHash = params.expectedTarget
    ? sha256Hex(params.expectedTarget.toLowerCase().trim())
    : undefined;

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      return { valid: false, message: "No active verification code. Request a new code." };
    }

    const d = snap.data() || {};
    if (Date.now() > Number(d.expiresAtMs || 0)) {
      tx.delete(ref);
      return { valid: false, message: "Code expired. Request a new code." };
    }

    const attempts = Number(d.attempts || 0);
    if (attempts >= OTP_MAX_ATTEMPTS) {
      tx.delete(ref);
      return { valid: false, message: "Too many incorrect attempts. Request a new code." };
    }

    const storedTargetHash = String(d.targetHash || "");
    if (expectedTargetHash && (!storedTargetHash || !timingSafeEqualStr(storedTargetHash, expectedTargetHash))) {
      tx.set(ref, { attempts: attempts + 1 }, { merge: true });
      return { valid: false, message: "Verification target mismatch. Request a new code." };
    }

    if (!timingSafeEqualStr(String(d.hash || ""), candidate)) {
      tx.set(ref, { attempts: attempts + 1 }, { merge: true });
      return { valid: false, message: "Incorrect verification code." };
    }

    tx.delete(ref);
    return { valid: true, message: "Verified.", targetHash: storedTargetHash };
  });
}

export function isEmailOtpConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL);
}

export async function sendEmailViaResend(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ sent: boolean; message: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    return {
      sent: false,
      message: "Email delivery is not configured (set RESEND_API_KEY and RESEND_FROM_EMAIL).",
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return { sent: false, message: "Email provider rejected the message." };
    }
    return { sent: true, message: "Email sent." };
  } catch {
    return { sent: false, message: "Failed to reach email provider." };
  }
}

export function getInviteBaseUrl(req: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_DASHBOARD_URL?.replace(/\/$/, "");
  if (configured) return configured;
  const proto = req.headers.get("x-forwarded-proto") || req.nextUrl.protocol.replace(":", "") || "https";
  const host = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || req.headers.get("host") || req.nextUrl.host;
  return `${proto}://${host}`;
}
