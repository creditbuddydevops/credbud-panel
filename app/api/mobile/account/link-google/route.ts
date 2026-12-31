import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  buildMergedProfileFields,
  getGoogleProviderEmail,
  hasFinancialRecords,
  isProtectedAccount,
  normalizeIndianPhone,
  reassignUserReferences,
} from "@/lib/accountMerge";
import { checkRateLimit, getClientIp, safeErrorMessage } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LinkGoogleSchema = z.object({
  idToken: z.string().min(50).max(16384),
});

const DEFAULT_GOOGLE_WEB_CLIENT_ID =
  "749085018510-118cnlkrdvgfqgjjufc9rhrimsh5g6ha.apps.googleusercontent.com";

interface GoogleTokenInfo {
  aud?: string;
  iss?: string;
  email?: string;
  email_verified?: string | boolean;
  exp?: string | number;
  name?: string;
  sub?: string;
}

async function verifyGoogleIdToken(idToken: string): Promise<{
  email: string;
  name: string;
} | null> {
  const expectedAud = (process.env.GOOGLE_WEB_CLIENT_ID || DEFAULT_GOOGLE_WEB_CLIENT_ID).trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
      { method: "GET", cache: "no-store", signal: controller.signal }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as GoogleTokenInfo;
    const iss = String(data.iss || "");
    const emailVerified = data.email_verified === true || data.email_verified === "true";
    const expMs = Number(data.exp || 0) * 1000;
    const email = String(data.email || "").trim().toLowerCase();

    if (data.aud !== expectedAud) return null;
    if (iss !== "accounts.google.com" && iss !== "https://accounts.google.com") return null;
    if (!emailVerified || !email || !email.includes("@")) return null;
    if (!expMs || expMs <= Date.now()) return null;

    return { email, name: String(data.name || "").trim() };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const ipLimit = checkRateLimit(`mobile-link-google-ip:${ip}`, 15, 10 * 60_000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many account link attempts. Please wait." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } }
    );
  }

  const authHeader = req.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(\S+)$/i);
  if (!match) {
    return NextResponse.json({ error: "Missing authorization token." }, { status: 401 });
  }
  const firebaseIdToken = match[1];
  if (firebaseIdToken.length < 50 || firebaseIdToken.length > 16384) {
    return NextResponse.json({ error: "Invalid authorization token." }, { status: 401 });
  }

  try {
    const raw = await req.json().catch(() => null);
    const parsed = LinkGoogleSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid Google token." }, { status: 400 });
    }

    const { adminAuth, adminDb, isAdminConfigured } = await import("@/lib/firebaseAdmin");
    if (!isAdminConfigured()) {
      return NextResponse.json({ error: "Authentication backend unavailable." }, { status: 503 });
    }

    const fbAuth = adminAuth();
    let decoded;
    try {
      decoded = await fbAuth.verifyIdToken(firebaseIdToken, true);
    } catch {
      return NextResponse.json({ error: "Session expired. Sign in again and retry." }, { status: 401 });
    }

    const currentUid = decoded.uid;
    if (decoded.reviewer === true || currentUid === "play_reviewer_readonly") {
      return NextResponse.json({ error: "Read-only review account cannot link Google." }, { status: 403 });
    }

    const googleInfo = await verifyGoogleIdToken(parsed.data.idToken);
    if (!googleInfo) {
      return NextResponse.json({ error: "Could not verify Google account. Try again." }, { status: 401 });
    }

    const db = adminDb();
    const currentRecord = await fbAuth.getUser(currentUid);

    let googleUser = null;
    try {
      googleUser = await fbAuth.getUserByEmail(googleInfo.email);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code !== "auth/user-not-found") throw err;
    }

    // No collision found on server -> ask client to complete native linkWithCredential
    if (!googleUser) {
      return NextResponse.json(
        { error: "Retry linking directly.", code: "RETRY_CLIENT_LINK" },
        { status: 409 }
      );
    }

    // Already linked to this exact same UID
    if (googleUser.uid === currentUid) {
      const phoneDigits = currentRecord.phoneNumber
        ? normalizeIndianPhone(currentRecord.phoneNumber)
        : "";
      const payload = await buildMergedProfileFields(db, null, currentUid, {
        phone: phoneDigits || undefined,
        email: googleInfo.email,
        isPhoneVerified: Boolean(currentRecord.phoneNumber),
        displayName: currentRecord.displayName || googleInfo.name || undefined,
      });
      await db.collection("users").doc(currentUid).set(payload, { merge: true });
      const customToken = await fbAuth.createCustomToken(currentUid, {
        phone_verified: Boolean(currentRecord.phoneNumber),
        auth_source: "google_phone_linked",
      });
      return NextResponse.json({
        success: true,
        uid: currentUid,
        email: googleInfo.email,
        phone: phoneDigits,
        merged: false,
        customToken,
      });
    }

    // Legacy split-account merge: currentUid (phone-only) -> googleUser.uid (Google account)
    const [currentAuditorSnap, hasRecords] = await Promise.all([
      db.collection("auditor").doc(currentUid).get().catch(() => null),
      hasFinancialRecords(db, currentUid),
    ]);

    if (isProtectedAccount(currentUid, currentRecord, Boolean(currentAuditorSnap?.exists))) {
      return NextResponse.json(
        { error: "Current account is protected and cannot be merged automatically." },
        { status: 409 }
      );
    }

    const currentGoogleEmail = getGoogleProviderEmail(currentRecord);
    if (currentGoogleEmail && currentGoogleEmail !== googleInfo.email) {
      return NextResponse.json(
        { error: "This phone profile is already linked to a different Google account." },
        { status: 409 }
      );
    }

    if (
      googleUser.phoneNumber &&
      currentRecord.phoneNumber &&
      googleUser.phoneNumber !== currentRecord.phoneNumber
    ) {
      return NextResponse.json(
        { error: "This Google account is already linked to a different mobile number." },
        { status: 409 }
      );
    }

    if (hasRecords) {
      return NextResponse.json(
        { error: "This phone account has active loan history. Contact support to merge." },
        { status: 409 }
      );
    }

    const phoneToAttach = currentRecord.phoneNumber || googleUser.phoneNumber || "";
    const phoneDigits = phoneToAttach ? normalizeIndianPhone(phoneToAttach) : "";

    const mergedProfile = await buildMergedProfileFields(db, currentUid, googleUser.uid, {
      phone: phoneDigits || undefined,
      email: googleInfo.email,
      isPhoneVerified: Boolean(phoneToAttach),
      displayName: googleUser.displayName || googleInfo.name || currentRecord.displayName || undefined,
    });

    await reassignUserReferences(db, currentUid, googleUser.uid);
    await db.collection("users").doc(googleUser.uid).set(mergedProfile, { merge: true });
    await db.collection("users").doc(currentUid).delete().catch(() => {});

    // Delete orphan phone-only Auth account first so Firebase frees phoneNumber for googleUser.uid
    await fbAuth.deleteUser(currentUid);

    const mergedName = String(mergedProfile.name || "").trim();
    const updatePayload: { phoneNumber?: string; displayName?: string } = {};
    if (phoneToAttach && googleUser.phoneNumber !== phoneToAttach) {
      updatePayload.phoneNumber = phoneToAttach;
    }
    if (mergedName && (!googleUser.displayName || googleUser.displayName === "Member")) {
      updatePayload.displayName = mergedName;
    }
    if (Object.keys(updatePayload).length > 0) {
      await fbAuth.updateUser(googleUser.uid, updatePayload);
    }

    const customToken = await fbAuth.createCustomToken(googleUser.uid, {
      phone_verified: Boolean(phoneToAttach),
      auth_source: "merged_google_phone",
    });

    return NextResponse.json({
      success: true,
      uid: googleUser.uid,
      email: googleInfo.email,
      phone: phoneDigits,
      merged: true,
      customToken,
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Unable to link Google account right now.") },
      { status: 500 }
    );
  }
}
