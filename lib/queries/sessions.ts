import { adminDb, isAdminConfigured } from "@/lib/firebaseAdmin";
import { timestampToISO } from "@/lib/timeUtils";

export async function getSessions(userId?: string, limit: number = 50) {
  if (!isAdminConfigured()) return [];

  try {
    const db = adminDb();
    let query: FirebaseFirestore.Query = db.collection("sessions").orderBy("startedAt", "desc").limit(limit);

    if (userId) {
      query = query.where("userId", "==", userId);
    }

    const snap = await query.get();
    return snap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        sessionId: doc.id,
        ...d,
        startedAt: timestampToISO(d.startedAt),
        endedAt: d.endedAt ? timestampToISO(d.endedAt) : null,
      };
    });
  } catch (error) {
    console.error("Error in getSessions:", error);
    return [];
  }
}

export async function getSession(sessionId: string) {
  if (!isAdminConfigured()) return null;

  try {
    const db = adminDb();
    const docSnap = await db.collection("sessions").doc(sessionId).get();
    if (!docSnap.exists) return null;

    const sessionData = docSnap.data();

    // Query events for this session
    const eventsSnap = await db
      .collection("events")
      .where("sessionId", "==", sessionId)
      .orderBy("timestamp", "asc")
      .limit(100)
      .get();

    // Query logs for this session
    const logsSnap = await db
      .collection("app_logs")
      .where("sessionId", "==", sessionId)
      .orderBy("timestamp", "asc")
      .limit(100)
      .get();

    const timeline: any[] = [];
    eventsSnap.forEach((doc) => {
      const d = doc.data();
      timeline.push({
        type: "event",
        id: doc.id,
        ...d,
        timestamp: timestampToISO(d.timestamp),
      });
    });

    logsSnap.forEach((doc) => {
      const d = doc.data();
      timeline.push({
        type: "log",
        id: doc.id,
        ...d,
        timestamp: timestampToISO(d.timestamp),
      });
    });

    // Sort combined timeline chronologically
    timeline.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    return {
      session: {
        id: docSnap.id,
        ...sessionData,
        startedAt: timestampToISO(sessionData?.startedAt),
        endedAt: sessionData?.endedAt ? timestampToISO(sessionData?.endedAt) : null,
      },
      timeline,
    };
  } catch (error) {
    console.error("Error in getSession:", error);
    return null;
  }
}
