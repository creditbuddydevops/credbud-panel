import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isAdminConfigured } from "@/lib/firebaseAdmin";
import { withCache } from "@/lib/cache";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { timestampToISO } from "@/lib/timeUtils";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const rl = checkRateLimit(`health-check:${getClientIp(req)}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many health checks" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  if (!isAdminConfigured()) {
    return NextResponse.json({
      configured: false,
      firestoreConnected: false,
      authConnected: false,
      collections: {
        app_logs: { latest: null, active24h: false },
        events: { latest: null, active24h: false },
        sessions: { latest: null, active24h: false },
        presence: { latest: null, active24h: false },
      },
      message: "Firebase Admin SDK service account key not configured in .env.local",
    });
  }

  // M-03 fix: cache probe results for 30s to prevent unauthenticated Auth/Firestore quota exhaustion
  const payload = await withCache("health-check:status", 30_000, async () => {
    const db = adminDb();
    const auth = adminAuth();

    let firestoreConnected = false;
    let authConnected = false;

    const collectionsToCheck = ["app_logs", "events", "sessions", "presence"];
    const collectionStatus: Record<string, { latest: string | null; active24h: boolean }> = {};
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [authResult, ...colResults] = await Promise.all([
      auth
        .listUsers(1)
        .then(() => true)
        .catch((err: unknown) => {
          console.error("Auth test failed:", err instanceof Error ? err.message.slice(0, 120) : "unknown");
          return false;
        }),
      ...collectionsToCheck.map(async (col) => {
        try {
          const timeField = col === "sessions" ? "startedAt" : col === "presence" ? "lastSeen" : "timestamp";
          const snap = await db.collection(col).orderBy(timeField, "desc").select(timeField).limit(1).get();
          if (!snap.empty) {
            const docData = snap.docs[0].data();
            const latestIso = timestampToISO(docData[timeField]);
            return { col, ok: true, latest: latestIso, active24h: new Date(latestIso) >= twentyFourHoursAgo };
          }
          return { col, ok: true, latest: null, active24h: false };
        } catch {
          return { col, ok: false, latest: null, active24h: false };
        }
      }),
    ]);

    authConnected = authResult;
    for (const res of colResults) {
      if (res.ok) firestoreConnected = true;
      collectionStatus[res.col] = { latest: res.latest, active24h: res.active24h };
    }

    return {
      configured: true,
      firestoreConnected,
      authConnected,
      collections: collectionStatus,
      message: firestoreConnected && authConnected ? "All Firebase connections verified and active" : "Partial connection",
    };
  });

  return NextResponse.json(payload, {
    headers: { "Cache-Control": "private, max-age=15" },
  });
}
