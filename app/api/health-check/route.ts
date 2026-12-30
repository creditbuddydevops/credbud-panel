import { NextResponse } from "next/server";
import { adminDb, adminAuth, isAdminConfigured } from "@/lib/firebaseAdmin";
import { timestampToISO } from "@/lib/timeUtils";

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

  // Test Auth
  try {
    await auth.listUsers(1);
    authConnected = true;
  } catch (err: any) {
    console.error("Auth test failed:", err.message);
  }

  // Test Firestore & check collections
  const collectionsToCheck = ["app_logs", "events", "sessions", "presence"];
  const collectionStatus: Record<string, { latest: string | null; active24h: boolean }> = {};
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  for (const col of collectionsToCheck) {
    try {
      const timeField = col === "sessions" ? "startedAt" : col === "presence" ? "lastSeen" : "timestamp";
      const snap = await db.collection(col).orderBy(timeField, "desc").limit(1).get();
      firestoreConnected = true;

      if (!snap.empty) {
        const docData = snap.docs[0].data();
        const rawTime = docData[timeField];
        const latestIso = timestampToISO(rawTime);
        const latestDate = new Date(latestIso);
        collectionStatus[col] = {
          latest: latestIso,
          active24h: latestDate >= twentyFourHoursAgo,
        };
      } else {
        collectionStatus[col] = { latest: null, active24h: false };
      }
    } catch {
      collectionStatus[col] = { latest: null, active24h: false };
    }
  }

  return NextResponse.json({
    configured: true,
    firestoreConnected,
    authConnected,
    collections: collectionStatus,
    message: firestoreConnected && authConnected ? "All Firebase connections verified and active" : "Partial connection",
  });
}
