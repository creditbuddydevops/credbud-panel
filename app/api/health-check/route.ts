import { NextResponse } from "next/server";
import { adminDb, adminAuth, isAdminConfigured } from "@/lib/firebaseAdmin";
import { timestampToISO } from "@/lib/timeUtils";

export const dynamic = "force-dynamic";

export async function GET() {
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
      .catch((err: any) => {
        console.error("Auth test failed:", err.message);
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

  return NextResponse.json({
    configured: true,
    firestoreConnected,
    authConnected,
    collections: collectionStatus,
    message: firestoreConnected && authConnected ? "All Firebase connections verified and active" : "Partial connection",
  });
}
