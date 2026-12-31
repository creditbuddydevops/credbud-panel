import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sha256Hex } from "@/lib/mfaCrypto";
import { checkRateLimit, getClientIp, safeErrorMessage } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DeleteAccountSchema = z.object({
  confirm: z.literal("DELETE"),
});

async function deleteQueryInBatches(
  query: FirebaseFirestore.Query,
  maxBatches = 10
): Promise<number> {
  let deleted = 0;
  for (let i = 0; i < maxBatches; i++) {
    const snap = await query.limit(400).get();
    if (snap.empty) break;
    const batch = query.firestore.batch();
    snap.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    deleted += snap.size;
    if (snap.size < 400) break;
  }
  return deleted;
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const ipLimit = checkRateLimit(`mobile-account-delete-ip:${ip}`, 10, 60 * 60_000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many deletion requests. Please wait before trying again." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } }
    );
  }

  const authHeader = req.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(\S+)$/i);
  if (!match) {
    return NextResponse.json({ error: "Missing authorization token." }, { status: 401 });
  }
  const idToken = match[1];
  if (idToken.length < 50 || idToken.length > 16384) {
    return NextResponse.json({ error: "Invalid authorization token." }, { status: 401 });
  }

  try {
    const raw = await req.json().catch(() => null);
    const parsed = DeleteAccountSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Type DELETE to confirm permanent account deletion." },
        { status: 400 }
      );
    }

    const { adminAuth, adminDb, isAdminConfigured } = await import("@/lib/firebaseAdmin");
    if (!isAdminConfigured()) {
      return NextResponse.json({ error: "Account service unavailable." }, { status: 503 });
    }

    const fbAuth = adminAuth();
    let decoded;
    try {
      decoded = await fbAuth.verifyIdToken(idToken, true);
    } catch {
      return NextResponse.json(
        { error: "Session expired or invalid. Sign in again and retry." },
        { status: 401 }
      );
    }

    const uid = decoded.uid;
    if (decoded.reviewer === true || uid === "play_reviewer_readonly") {
      return NextResponse.json(
        { error: "Read-only review account cannot be deleted." },
        { status: 403 }
      );
    }

    if (decoded.admin === true) {
      return NextResponse.json(
        { error: "Dashboard administrator accounts cannot be deleted from this endpoint. Use the Team panel." },
        { status: 403 }
      );
    }

    const uidLimit = checkRateLimit(`mobile-account-delete-uid:${uid}`, 5, 60 * 60_000);
    if (!uidLimit.allowed) {
      return NextResponse.json(
        { error: "Too many attempts for this account." },
        { status: 429, headers: { "Retry-After": String(uidLimit.retryAfterSec) } }
      );
    }

    const db = adminDb();
    const auditorSnap = await db.collection("auditor").doc(uid).get();
    if (auditorSnap.exists) {
      return NextResponse.json(
        { error: "Dashboard team member accounts must be removed by an Owner in Team settings." },
        { status: 403 }
      );
    }

    const userRef = db.collection("users").doc(uid);

    // Delete user subcollections and associated records across shared collections
    const [loansDeleted, txDeleted, complaintsDeleted, waitlistDeleted, logsDeleted, eventsDeleted, sessionsDeleted] =
      await Promise.all([
        deleteQueryInBatches(userRef.collection("loans")),
        deleteQueryInBatches(userRef.collection("transactions")),
        deleteQueryInBatches(db.collection("complaints").where("userId", "==", uid)),
        deleteQueryInBatches(db.collection("waitlist").where("userId", "==", uid)),
        deleteQueryInBatches(db.collection("app_logs").where("userId", "==", uid)),
        deleteQueryInBatches(db.collection("events").where("userId", "==", uid)),
        deleteQueryInBatches(db.collection("sessions").where("userId", "==", uid)),
      ]);

    const cleanupPromises: Promise<unknown>[] = [
      userRef.delete().catch(() => {}),
      db.collection("presence").doc(uid).delete().catch(() => {}),
    ];

    const phoneDigits = String(decoded.phone_number || "").replace(/\D/g, "").slice(-10);
    if (/^[6-9]\d{9}$/.test(phoneDigits)) {
      cleanupPromises.push(
        db.collection("mobile_otps").doc(sha256Hex(`app:${phoneDigits}`)).delete().catch(() => {})
      );
    }

    await Promise.all(cleanupPromises);

    // Delete Firebase Auth account (irreversible)
    await fbAuth.deleteUser(uid);

    // Write anonymized compliance record (no email, phone, or PII retained)
    await db.collection("admin_audit").add({
      actorUid: "self_service",
      actorEmail: "deleted_user",
      actorRole: "Member",
      action: "mobile.account_deleted",
      target: `uid_hash:${sha256Hex(uid).slice(0, 16)}`,
      summary: "User completed self-service account and personal data deletion",
      before: null,
      after: {
        loansDeleted,
        txDeleted,
        complaintsDeleted,
        waitlistDeleted,
        logsDeleted,
        eventsDeleted,
        sessionsDeleted,
      },
      ip,
      userAgent: (req.headers.get("user-agent") || "").slice(0, 200),
      timestamp: new Date().toISOString(),
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      message: "Your account and associated personal data have been deleted.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to delete account. Please try again.") },
      { status: 500 }
    );
  }
}
