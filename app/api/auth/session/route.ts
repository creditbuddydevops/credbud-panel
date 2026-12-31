import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { clearSessionCacheForUid, getPrimarySession, getServerSession } from "@/lib/auth";
import {
  MFA_COOKIE_NAME,
  getAuditorByUid,
  recordAuditorEvent,
  upsertAuditorOnLogin,
} from "@/lib/auditor";
import { verifyMfaCookieValue } from "@/lib/mfaCrypto";
import {
  checkRateLimit,
  getClientIp,
  safeErrorMessage,
  verifySameOrigin,
  writeAuditLog,
} from "@/lib/security";
import type { AdminRole } from "@/types";

const SessionPostSchema = z.object({
  idToken: z.string().min(50).max(16384),
});

const ALLOWED_ROLES: AdminRole[] = ["Owner", "Admin", "Developer", "Support", "Viewer"];
const FIVE_DAYS_MS = 1000 * 60 * 60 * 24 * 5;

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(`session:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Wait and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const raw = await req.json();
    const parsed = SessionPostSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid ID token payload" }, { status: 400 });
    }

    const { adminAuth, isAdminConfigured } = await import("@/lib/firebaseAdmin");
    if (!isAdminConfigured()) {
      return NextResponse.json(
        { error: "Firebase Admin credentials are not configured on the server" },
        { status: 503 }
      );
    }

    const auth = adminAuth();
    const decodedToken = await auth.verifyIdToken(parsed.data.idToken, true);
    if (!decodedToken.email || decodedToken.email_verified !== true) {
      return NextResponse.json(
        { error: "Access denied. Verify your email address before signing in." },
        { status: 403 }
      );
    }

    const existingAuditor = await getAuditorByUid(decodedToken.uid);

    if (existingAuditor && existingAuditor.status !== "active") {
      await writeAuditLog({
        actor: { uid: decodedToken.uid, email: decodedToken.email || "", role: existingAuditor.role },
        action: "auth.step1_denied",
        target: `auditor:${decodedToken.uid}`,
        summary: `Denied login: account status is ${existingAuditor.status}`,
        req,
      });
      return NextResponse.json(
        { error: "Access denied. Contact an administrator if you need access." },
        { status: 403 }
      );
    }

    if (!existingAuditor && decodedToken.admin !== true) {
      return NextResponse.json(
        { error: "Access denied. Contact an administrator if you need access." },
        { status: 403 }
      );
    }

    // M-01 fix: fail closed to least-privilege Viewer on missing/malformed role claim
    const claimedRole: AdminRole =
      typeof decodedToken.role === "string" && ALLOWED_ROLES.includes(decodedToken.role as AdminRole)
        ? (decodedToken.role as AdminRole)
        : "Viewer";

    const auditor = await upsertAuditorOnLogin({
      uid: decodedToken.uid,
      email: decodedToken.email || "",
      displayName: decodedToken.name || (decodedToken.email ? decodedToken.email.split("@")[0] : "Admin"),
      role: claimedRole,
      req,
    });

    const sessionCookie = await auth.createSessionCookie(parsed.data.idToken, {
      expiresIn: FIVE_DAYS_MS,
    });

    await writeAuditLog({
      actor: { uid: auditor.uid, email: auditor.email, role: auditor.role },
      action: "auth.step1_login",
      target: `auditor:${auditor.uid}`,
      summary: "Primary sign-in verified; proceeding to mandatory 2-step verification",
      req,
    });

    const response = NextResponse.json({
      status: "mfa_required",
      mfaEnrolled: auditor.mfa.enrolled,
      user: {
        uid: auditor.uid,
        email: auditor.email,
        displayName: auditor.displayName,
        role: auditor.role,
      },
    });

    response.cookies.set("__session", sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: FIVE_DAYS_MS / 1000,
      path: "/",
    });

    // Always force fresh 2-step verification on every new Step 1 sign-in
    response.cookies.set(MFA_COOKIE_NAME, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 0,
      path: "/",
    });

    return response;
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Authentication failed") },
      { status: 401 }
    );
  }
}

export async function GET(req: NextRequest) {
  const full = await getServerSession(req);
  if (full) {
    return NextResponse.json({
      authenticated: true,
      mfaVerified: true,
      user: {
        uid: full.uid,
        email: full.email,
        displayName: full.displayName,
        role: full.role,
        mfaMethod: full.mfaMethod,
      },
    });
  }

  const primary = await getPrimarySession();
  if (primary) {
    return NextResponse.json(
      { authenticated: true, mfaVerified: false, code: "MFA_REQUIRED" },
      { status: 401 }
    );
  }

  return NextResponse.json({ authenticated: false }, { status: 401 });
}

export async function DELETE(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const primary = await getPrimarySession();
  const rawMfa = req.cookies.get(MFA_COOKIE_NAME)?.value;
  const sessionId = rawMfa ? verifyMfaCookieValue(rawMfa) : null;

  if (sessionId) {
    try {
      const { adminDb } = await import("@/lib/firebaseAdmin");
      await adminDb().collection("auditor_sessions").doc(sessionId).set(
        { revoked: true, revokedAt: new Date().toISOString() },
        { merge: true }
      );
    } catch {
      // Ignore cleanup failures during logout
    }
  }

  if (primary) {
    clearSessionCacheForUid(primary.uid);
    await recordAuditorEvent(primary.uid, {
      type: "logout",
      summary: "Signed out and revoked active MFA session",
      ip: getClientIp(req),
      userAgent: (req.headers.get("user-agent") || "").slice(0, 200),
    });
    await writeAuditLog({
      actor: primary,
      action: "auth.logout",
      target: `auditor:${primary.uid}`,
      summary: "Signed out and cleared session cookies",
      req,
    });
  }

  const response = NextResponse.json({ status: "logged_out" });
  for (const name of ["__session", MFA_COOKIE_NAME]) {
    response.cookies.set(name, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 0,
      path: "/",
    });
  }
  return response;
}
