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
import { hashOtp, sha256Hex } from "@/lib/mfaCrypto";
import {
  checkRateLimit,
  getClientIp,
  safeErrorMessage,
  timingSafeEqualStr,
} from "@/lib/security";

const VerifyMobileOtpSchema = z.object({
  phone: z.string().min(10).max(16),
  otp: z.string().regex(/^\d{6}$/, "Enter a valid 6-digit code"),
});

const OTP_MAX_ATTEMPTS = 5;

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const ipLimit = checkRateLimit(`mobile-app-verify-ip:${ip}`, 15, 10 * 60_000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many verification attempts." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } }
    );
  }

  try {
    const raw = await req.json().catch(() => null);
    const parsed = VerifyMobileOtpSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a valid mobile number and 6-digit code." }, { status: 400 });
    }

    const phone = normalizeIndianPhone(parsed.data.phone);
    if (!/^[6-9]\d{9}$/.test(phone)) {
      return NextResponse.json({ error: "Invalid mobile number." }, { status: 400 });
    }

    const { adminAuth, adminDb, isAdminConfigured } = await import("@/lib/firebaseAdmin");
    if (!isAdminConfigured()) {
      return NextResponse.json({ error: "Authentication backend unavailable." }, { status: 503 });
    }

    const fbAuth = adminAuth();
    const db = adminDb();

    // Optional Bearer ID token = LINK mode (bind verified phone directly onto the current signed-in user!)
    const authHeader = req.headers.get("authorization") || "";
    const bearerMatch = authHeader.match(/^Bearer\s+(\S+)$/i);
    let linkTargetUid: string | null = null;
    if (bearerMatch) {
      const idToken = bearerMatch[1];
      if (idToken.length < 50 || idToken.length > 16384) {
        return NextResponse.json({ error: "Invalid session token." }, { status: 401 });
      }
      try {
        const decoded = await fbAuth.verifyIdToken(idToken, true);
        if (decoded.reviewer === true || decoded.uid === "play_reviewer_readonly") {
          return NextResponse.json(
            { error: "Read-only review account cannot bind a phone number." },
            { status: 403 }
          );
        }
        linkTargetUid = decoded.uid;
      } catch {
        return NextResponse.json(
          { error: "Session expired. Please sign in again and retry." },
          { status: 401 }
        );
      }
    }

    // Play Console reviewer sandbox (env-driven only; mints strictly read-only custom claim)
    // H-02 fix: enforce persistent Firestore attempt lockout (5 failures / 15m) before verifying static reviewer OTP
    const reviewerPhone = (process.env.PLAY_REVIEW_PHONE || "").replace(/\D/g, "").slice(-10);
    const reviewerOtp = (process.env.PLAY_REVIEW_OTP || "").trim();
    if (!linkTargetUid && reviewerPhone && reviewerOtp && phone === reviewerPhone) {
      const lockRef = db.collection("mobile_otps").doc(sha256Hex(`reviewer-lock:${phone}`));
      const now = Date.now();
      const LOCK_WINDOW_MS = 15 * 60_000;

      const reviewerCheck = await db.runTransaction(async (tx) => {
        const lockSnap = await tx.get(lockRef);
        let attempts = 0;
        let windowEndsAtMs = now + LOCK_WINDOW_MS;
        if (lockSnap.exists) {
          const d = lockSnap.data() || {};
          if (now < Number(d.windowEndsAtMs || 0)) {
            attempts = Number(d.attempts || 0);
            windowEndsAtMs = Number(d.windowEndsAtMs);
            if (attempts >= OTP_MAX_ATTEMPTS) {
              return { ok: false as const, status: 429, error: "Too many incorrect attempts. Wait 15 minutes." };
            }
          }
        }
        if (!timingSafeEqualStr(parsed.data.otp, reviewerOtp)) {
          tx.set(lockRef, { attempts: attempts + 1, windowEndsAtMs, updatedAtMs: now });
          return { ok: false as const, status: 400, error: "Invalid verification code." };
        }
        tx.delete(lockRef);
        return { ok: true as const };
      });

      if (!reviewerCheck.ok) {
        return NextResponse.json({ error: reviewerCheck.error }, { status: reviewerCheck.status });
      }

      const customToken = await fbAuth.createCustomToken("play_reviewer_readonly", {
        reviewer: true,
        phone_number: `+91${phone}`,
      });
      return NextResponse.json({
        success: true,
        uid: "play_reviewer_readonly",
        reviewer: true,
        customToken,
        hasEmail: true,
        hasPhone: true,
        phone,
        email: "",
      });
    }

    // Refuse binding the reviewer phone to a real account
    if (linkTargetUid && reviewerPhone && phone === reviewerPhone) {
      return NextResponse.json(
        { error: "This phone number is reserved and cannot be linked." },
        { status: 400 }
      );
    }

    const docRef = db.collection("mobile_otps").doc(sha256Hex(`app:${phone}`));
    const candidateHash = hashOtp(`mobile-app:${phone}`, parsed.data.otp);

    const check = await db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists) {
        return { valid: false as const, error: "No active verification code. Request a new code." };
      }
      const d = snap.data() || {};
      if (!d.otpHash || Date.now() > Number(d.expiresAtMs || 0)) {
        // Clear active OTP only — preserve dailyCount / dailyWindowStartMs / sentAtMs so limits cannot be bypassed
        tx.set(docRef, { otpHash: "", expiresAtMs: 0, attempts: 0 }, { merge: true });
        return { valid: false as const, error: "Verification code expired. Request a new code." };
      }
      const attempts = Number(d.attempts || 0);
      if (attempts >= OTP_MAX_ATTEMPTS) {
        tx.set(docRef, { otpHash: "", expiresAtMs: 0 }, { merge: true });
        return { valid: false as const, error: "Too many incorrect attempts. Request a new code." };
      }
      if (!timingSafeEqualStr(String(d.otpHash || ""), candidateHash)) {
        tx.set(docRef, { attempts: attempts + 1 }, { merge: true });
        return { valid: false as const, error: "Invalid verification code." };
      }
      // Clear OTP after successful verification while keeping persistent daily rate-limit counters intact
      tx.set(docRef, { otpHash: "", expiresAtMs: 0, attempts: 0 }, { merge: true });
      return { valid: true as const };
    });

    if (!check.valid) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    const e164 = `+91${phone}`;

    // ---- MODE A: BIND verified phone onto the CURRENT signed-in Firebase user (never split accounts!) ----
    if (linkTargetUid) {
      const currentRecord = await fbAuth.getUser(linkTargetUid);
      let existingByPhone = null;
      try {
        existingByPhone = await fbAuth.getUserByPhoneNumber(e164);
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code !== "auth/user-not-found") throw err;
      }

      let mergedFromUid: string | null = null;

      if (existingByPhone && existingByPhone.uid !== linkTargetUid) {
        const otherUid = existingByPhone.uid;
        const [auditorSnap, hasRecords] = await Promise.all([
          db.collection("auditor").doc(otherUid).get().catch(() => null),
          hasFinancialRecords(db, otherUid),
        ]);
        const otherGoogleEmail = getGoogleProviderEmail(existingByPhone);
        const currentEmail = (currentRecord.email || "").trim().toLowerCase();

        if (isProtectedAccount(otherUid, existingByPhone, Boolean(auditorSnap?.exists))) {
          return NextResponse.json(
            { error: "This mobile number is linked to a protected account and cannot be moved." },
            { status: 409 }
          );
        }
        if (otherGoogleEmail && otherGoogleEmail !== currentEmail) {
          return NextResponse.json(
            { error: "This mobile number is already linked to a different Google account." },
            { status: 409 }
          );
        }
        if (hasRecords) {
          return NextResponse.json(
            { error: "This mobile number already belongs to an active account with loan history. Contact support to merge." },
            { status: 409 }
          );
        }

        // Safely absorb legacy orphan phone-only account into linkTargetUid before releasing e164
        const profilePayload = await buildMergedProfileFields(db, otherUid, linkTargetUid, {
          phone,
          email: currentRecord.email || undefined,
          isPhoneVerified: true,
          displayName: currentRecord.displayName || undefined,
        });
        await reassignUserReferences(db, otherUid, linkTargetUid);
        await db.collection("users").doc(linkTargetUid).set(profilePayload, { merge: true });
        await db.collection("users").doc(otherUid).delete().catch(() => {});
        await fbAuth.deleteUser(otherUid);
        mergedFromUid = otherUid;

        const mergedName = String(profilePayload.name || "").trim();
        await fbAuth.updateUser(linkTargetUid, {
          phoneNumber: e164,
          ...(mergedName && (!currentRecord.displayName || currentRecord.displayName === "Member")
            ? { displayName: mergedName }
            : {}),
        });
      } else {
        // Attach phoneNumber straight onto current user in Firebase Auth
        if (currentRecord.phoneNumber !== e164) {
          await fbAuth.updateUser(linkTargetUid, { phoneNumber: e164 });
        }
        const profilePayload = await buildMergedProfileFields(db, null, linkTargetUid, {
          phone,
          email: currentRecord.email || undefined,
          isPhoneVerified: true,
          displayName: currentRecord.displayName || undefined,
        });
        await db.collection("users").doc(linkTargetUid).set(profilePayload, { merge: true });
      }

      const refreshed = await fbAuth.getUser(linkTargetUid);
      return NextResponse.json({
        success: true,
        uid: linkTargetUid,
        reviewer: false,
        bound: true,
        merged: Boolean(mergedFromUid),
        hasEmail: Boolean(refreshed.email),
        hasPhone: true,
        phone,
        email: refreshed.email || "",
      });
    }

    // ---- MODE B: Fresh Sign-In with Phone OTP ----
    let userRecord;
    try {
      userRecord = await fbAuth.getUserByPhoneNumber(e164);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === "auth/user-not-found") {
        userRecord = await fbAuth.createUser({
          phoneNumber: e164,
          displayName: "Member",
        });
      } else {
        throw err;
      }
    }

    const profilePayload = await buildMergedProfileFields(db, null, userRecord.uid, {
      phone,
      email: userRecord.email || undefined,
      isPhoneVerified: true,
      displayName: userRecord.displayName || undefined,
    });
    await db.collection("users").doc(userRecord.uid).set(profilePayload, { merge: true });

    const customToken = await fbAuth.createCustomToken(userRecord.uid, {
      phone_verified: true,
      auth_source: "server_otp",
    });

    return NextResponse.json({
      success: true,
      uid: userRecord.uid,
      reviewer: false,
      bound: false,
      merged: false,
      hasEmail: Boolean(userRecord.email),
      hasPhone: Boolean(userRecord.phoneNumber),
      phone,
      email: userRecord.email || "",
      customToken,
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Verification failed. Please try again.") },
      { status: 500 }
    );
  }
}
