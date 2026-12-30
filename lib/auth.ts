import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { AdminRole } from "@/types";
import { hasPermission } from "./rbac";
import { verifySameOrigin, sha256Hex } from "./security";
import { verifyMfaCookieValue } from "./mfaCrypto";
import { MFA_COOKIE_NAME, getAuditorByUid } from "./auditor";
import { deleteCachedByPrefix, getCached, setCached } from "./cache";

const ALLOWED_ROLES: AdminRole[] = ["Owner", "Admin", "Developer", "Support", "Viewer"];
const SESSION_CACHE_TTL_MS = 15_000;

export interface SessionUser {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  admin: boolean;
  mfaVerified: boolean;
  mfaMethod?: string;
  mfaSessionId?: string;
}

interface CachedSession {
  user: SessionUser;
  userAgentHash?: string;
  expiresAtMs: number;
}

function normalizeRole(raw: unknown): AdminRole {
  if (typeof raw === "string" && ALLOWED_ROLES.includes(raw as AdminRole)) {
    return raw as AdminRole;
  }
  return "Admin";
}

function primaryCacheKey(sessionCookie: string): string {
  return `auth:primary:${sha256Hex(sessionCookie)}`;
}

function mfaCacheKey(sessionCookie: string, mfaCookie: string): string {
  return `auth:mfa:${sha256Hex(`${sessionCookie}:${mfaCookie}`)}`;
}

export function clearSessionCacheForUid(uid: string): void {
  // Short TTL (15s) keeps revocation tight; clear all cached auth entries on explicit revoke/logout/role change.
  if (uid) {
    deleteCachedByPrefix("auth:");
  }
}

/**
 * Verifies Step 1 (Firebase Admin session cookie with revocation check) + active `auditor/{uid}` record.
 * Used ONLY by 2FA verification endpoints and session bootstrap — does NOT grant dashboard access on its own.
 */
export async function getPrimarySession(): Promise<SessionUser | null> {
  const cookieStore = cookies();
  const sessionCookie = cookieStore.get("__session")?.value;

  if (!sessionCookie || sessionCookie.length < 32) {
    return null;
  }

  const cacheKey = primaryCacheKey(sessionCookie);
  const cached = getCached<SessionUser>(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const { adminAuth, isAdminConfigured } = await import("./firebaseAdmin");
    if (!isAdminConfigured()) return null;

    const decoded = await adminAuth().verifySessionCookie(sessionCookie, true);
    const auditor = await getAuditorByUid(decoded.uid);

    // Must either be an active auditor OR hold the bootstrap `admin: true` claim (and not be suspended/revoked)
    if (auditor) {
      if (auditor.status !== "active") {
        return null;
      }
    } else if (decoded.admin !== true) {
      return null;
    }

    const effectiveRole = auditor ? auditor.role : normalizeRole(decoded.role);
    const isTopAdmin = effectiveRole === "Owner" || effectiveRole === "Admin" || decoded.admin === true;

    const session: SessionUser = {
      uid: decoded.uid,
      email: auditor?.email || decoded.email || "",
      displayName:
        auditor?.displayName || decoded.name || (decoded.email ? decoded.email.split("@")[0] : "Admin"),
      role: effectiveRole,
      admin: isTopAdmin,
      mfaVerified: false,
    };

    return setCached(cacheKey, session, SESSION_CACHE_TTL_MS);
  } catch {
    return null;
  }
}

async function verifyMfaForPrimary(
  primary: SessionUser,
  sessionCookie: string,
  req?: NextRequest
): Promise<SessionUser | null> {
  const cookieStore = cookies();
  const rawMfa = cookieStore.get(MFA_COOKIE_NAME)?.value;
  if (!rawMfa) return null;

  const cacheKey = mfaCacheKey(sessionCookie, rawMfa);
  const cached = getCached<CachedSession>(cacheKey);
  if (cached) {
    if (cached.expiresAtMs <= Date.now() || cached.user.uid !== primary.uid) {
      return null;
    }
    if (req && cached.userAgentHash) {
      const ua = (req.headers.get("user-agent") || "").slice(0, 240);
      if (cached.userAgentHash !== sha256Hex(ua)) {
        return null;
      }
    }
    return cached.user;
  }

  const sessionId = verifyMfaCookieValue(rawMfa);
  if (!sessionId) return null;

  try {
    const { adminDb } = await import("./firebaseAdmin");
    const snap = await adminDb().collection("auditor_sessions").doc(sessionId).get();
    if (!snap.exists) return null;

    const d = snap.data() || {};
    if (d.revoked === true) return null;
    if (d.uid !== primary.uid) return null;
    const expiresAtMs = d.expiresAt ? new Date(String(d.expiresAt)).getTime() : 0;
    if (!expiresAtMs || expiresAtMs <= Date.now()) return null;

    const storedUaHash = d.userAgentHash ? String(d.userAgentHash) : undefined;
    if (req && storedUaHash) {
      const ua = (req.headers.get("user-agent") || "").slice(0, 240);
      if (storedUaHash !== sha256Hex(ua)) {
        return null;
      }
    }

    const verifiedUser: SessionUser = {
      ...primary,
      mfaVerified: true,
      mfaMethod: String(d.method || ""),
      mfaSessionId: sessionId,
    };

    setCached<CachedSession>(
      cacheKey,
      { user: verifiedUser, userAgentHash: storedUaHash, expiresAtMs },
      Math.min(SESSION_CACHE_TTL_MS, Math.max(1000, expiresAtMs - Date.now()))
    );

    return verifiedUser;
  } catch {
    return null;
  }
}

/**
 * Full strict dashboard session: Step 1 Firebase cookie + Step 2 HMAC-signed & Firestore-backed MFA session.
 * Fails closed if EITHER cookie is missing, invalid, revoked, expired, or UA-mismatched.
 */
export async function getServerSession(req?: NextRequest): Promise<SessionUser | null> {
  const sessionCookie = cookies().get("__session")?.value;
  if (!sessionCookie || sessionCookie.length < 32) return null;

  const primary = await getPrimarySession();
  if (!primary) return null;

  return verifyMfaForPrimary(primary, sessionCookie, req);
}

export async function requirePrimarySession(
  req?: NextRequest
): Promise<{ session: SessionUser; response?: never } | { session?: never; response: NextResponse }> {
  if (req && !verifySameOrigin(req)) {
    return {
      response: NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 }),
    };
  }
  const session = await getPrimarySession();
  if (!session) {
    return {
      response: NextResponse.json({ error: "Unauthorized: sign in first" }, { status: 401 }),
    };
  }
  return { session };
}

export async function requireSession(
  req?: NextRequest
): Promise<{ session: SessionUser; response?: never } | { session?: never; response: NextResponse }> {
  if (req && !verifySameOrigin(req)) {
    return {
      response: NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 }),
    };
  }

  const sessionCookie = cookies().get("__session")?.value;
  if (!sessionCookie || sessionCookie.length < 32) {
    return {
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const primary = await getPrimarySession();
  if (!primary) {
    return {
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const session = await verifyMfaForPrimary(primary, sessionCookie, req);
  if (!session) {
    return {
      response: NextResponse.json(
        { error: "Two-step verification required", code: "MFA_REQUIRED" },
        { status: 401 }
      ),
    };
  }

  return { session };
}

export async function requirePermission(
  permission: string,
  req?: NextRequest
): Promise<{ session: SessionUser; response?: never } | { session?: never; response: NextResponse }> {
  const authResult = await requireSession(req);
  if (authResult.response) return authResult;

  if (!hasPermission(authResult.session.role, permission)) {
    return {
      response: NextResponse.json(
        { error: `Forbidden: missing permission '${permission}'` },
        { status: 403 }
      ),
    };
  }

  return { session: authResult.session };
}
