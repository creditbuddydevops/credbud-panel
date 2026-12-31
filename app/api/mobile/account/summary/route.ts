import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, safeErrorMessage } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const ipLimit = checkRateLimit(`mobile-account-summary-ip:${ip}`, 30, 10 * 60_000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Wait before trying again." },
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
        { error: "Session expired or invalid. Verify your phone number again." },
        { status: 401 }
      );
    }

    const uid = decoded.uid;
    const db = adminDb();
    const userRef = db.collection("users").doc(uid);

    const [
      authRecord,
      userSnap,
      auditorSnap,
      loansCount,
      txCount,
      complaintsCount,
      waitlistCount,
    ] = await Promise.all([
      fbAuth.getUser(uid).catch(() => null),
      userRef.get().catch(() => null),
      db.collection("auditor").doc(uid).get().catch(() => null),
      userRef.collection("loans").count().get().catch(() => null),
      userRef.collection("transactions").count().get().catch(() => null),
      db.collection("complaints").where("userId", "==", uid).count().get().catch(() => null),
      db.collection("waitlist").where("userId", "==", uid).count().get().catch(() => null),
    ]);

    const profile = userSnap?.exists ? userSnap.data() || {} : {};
    const isReviewer = decoded.reviewer === true || uid === "play_reviewer_readonly";
    const isAdminOrTeam = decoded.admin === true || Boolean(auditorSnap?.exists);

    let blockedReason: string | null = null;
    if (isReviewer) {
      blockedReason = "Read-only Play Console review account cannot be deleted.";
    } else if (isAdminOrTeam) {
      blockedReason = "Dashboard team accounts must be removed by an Owner in Team settings.";
    }

    const rawPhone = String(profile.phone || authRecord?.phoneNumber || decoded.phone_number || "");
    const rawEmail = String(profile.email || authRecord?.email || decoded.email || "");
    const profileName = String(profile.name || "").trim();
    const authName = String(authRecord?.displayName || "").trim();
    const displayName =
      (profileName && profileName !== "Member" ? profileName : "") ||
      (authName && authName !== "Member" ? authName : "") ||
      (rawEmail ? rawEmail.split("@")[0] : "") ||
      "Member";

    return NextResponse.json({
      data: {
        uidPreview: `${uid.slice(0, 6)}...${uid.slice(-4)}`,
        name: displayName,
        phone: rawPhone || null,
        email: rawEmail || null,
        createdAt: authRecord?.metadata?.creationTime || null,
        lastSignInAt: authRecord?.metadata?.lastSignInTime || null,
        counts: {
          loans: loansCount ? loansCount.data().count : 0,
          transactions: txCount ? txCount.data().count : 0,
          complaints: complaintsCount ? complaintsCount.data().count : 0,
          waitlist: waitlistCount ? waitlistCount.data().count : 0,
        },
        canDelete: !blockedReason,
        blockedReason,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Unable to load account details.") },
      { status: 500 }
    );
  }
}
