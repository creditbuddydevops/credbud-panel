import { adminDb, isAdminConfigured } from "@/lib/firebaseAdmin";
import { timestampToISO } from "@/lib/timeUtils";

export async function getRealtimeData() {
  if (!isAdminConfigured()) {
    return {
      activeUsers: 0,
      screens: [],
      recentLogs: [],
      countries: [],
    };
  }

  try {
    const db = adminDb();
    const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);

    // 1. Presence docs
    const presenceSnap = await db
      .collection("presence")
      .where("lastSeen", ">=", twoMinutesAgo)
      .limit(500)
      .get();

    const screensMap = new Map<string, number>();
    const countriesMap = new Map<string, number>();

    presenceSnap.forEach((doc) => {
      const d = doc.data();
      const screen = d.screen || "HomeScreen";
      const country = d.country || "IN";
      screensMap.set(screen, (screensMap.get(screen) || 0) + 1);
      countriesMap.set(country, (countriesMap.get(country) || 0) + 1);
    });

    // 2. Recent live logs (last 50 logs)
    const logsSnap = await db
      .collection("app_logs")
      .orderBy("timestamp", "desc")
      .limit(30)
      .get();

    const recentLogs = logsSnap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        ...d,
        timestamp: timestampToISO(d.timestamp),
      };
    });

    const screens = Array.from(screensMap.entries())
      .map(([screen, count]) => ({ screen, count }))
      .sort((a, b) => b.count - a.count);

    const countries = Array.from(countriesMap.entries())
      .map(([country, count]) => ({ country, count }))
      .sort((a, b) => b.count - a.count);

    return {
      activeUsers: presenceSnap.size,
      screens,
      recentLogs,
      countries,
    };
  } catch (error) {
    console.error("Error in getRealtimeData:", error);
    return {
      activeUsers: 0,
      screens: [],
      recentLogs: [],
      countries: [],
    };
  }
}
