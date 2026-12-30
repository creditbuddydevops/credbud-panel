import { adminDb, isAdminConfigured } from "@/lib/firebaseAdmin";
import { parseTimeRange } from "@/lib/timeUtils";

export async function getAnalytics(range: string = "7d") {
  const { from, to } = parseTimeRange(range);
  if (!isAdminConfigured()) {
    return {
      topEvents: [],
      topScreens: [],
      growthData: [],
      dau: 0,
      mau: 0,
      stickiness: 0,
      totalEvents: 0,
    };
  }

  try {
    const db = adminDb();
    const eventsSnap = await db
      .collection("events")
      .where("timestamp", ">=", from)
      .where("timestamp", "<=", to)
      .limit(3000)
      .get();

    const eventCountMap = new Map<string, { count: number; users: Set<string>; lastSeen: Date }>();
    const screenCountMap = new Map<string, number>();

    eventsSnap.forEach((doc) => {
      const d = doc.data();
      const name = d.name || "custom_event";
      const uid = d.userId || d.uid || "anonymous";
      const ts = d.timestamp?.toDate ? d.timestamp.toDate() : new Date();

      const existing = eventCountMap.get(name) || { count: 0, users: new Set<string>(), lastSeen: ts };
      existing.count += 1;
      existing.users.add(uid);
      if (ts > existing.lastSeen) existing.lastSeen = ts;
      eventCountMap.set(name, existing);

      if (name === "screen_view" || d.screenName) {
        const screen = d.screenName || d.screen || "MainScreen";
        screenCountMap.set(screen, (screenCountMap.get(screen) || 0) + 1);
      }
    });

    const topEvents = Array.from(eventCountMap.entries())
      .map(([name, data]) => ({
        name,
        count: data.count,
        users: data.users.size,
        lastSeen: data.lastSeen.toISOString(),
      }))
      .sort((a, b) => b.count - a.count);

    const topScreens = Array.from(screenCountMap.entries())
      .map(([screen, views]) => ({ screen, views }))
      .sort((a, b) => b.views - a.views);

    // Calculate real DAU & MAU from sessions
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [dauSnap, mauSnap, usersCountSnap] = await Promise.all([
      db.collection("sessions").where("startedAt", ">=", oneDayAgo).limit(2000).get().catch(() => null),
      db.collection("sessions").where("startedAt", ">=", thirtyDaysAgo).limit(5000).get().catch(() => null),
      db.collection("users").count().get().catch(() => null),
    ]);

    const dauUsers = new Set<string>();
    if (dauSnap) {
      dauSnap.forEach((doc) => {
        const u = doc.data().userId || doc.data().uid;
        if (u) dauUsers.add(u);
      });
    }

    const mauUsers = new Set<string>();
    if (mauSnap) {
      mauSnap.forEach((doc) => {
        const u = doc.data().userId || doc.data().uid;
        if (u) mauUsers.add(u);
      });
    }

    const totalRegistered = usersCountSnap ? usersCountSnap.data().count : dauUsers.size;
    const dau = dauUsers.size;
    const mau = Math.max(mauUsers.size, dau);
    const stickiness = mau > 0 ? Math.round((dau / mau) * 1000) / 10 : 0;

    // Growth trajectory data by day
    const dayMap = new Map<string, { totalUsers: number; dau: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
      const dayLabel = d.toLocaleDateString("en-US", { weekday: "short" });
      dayMap.set(dayLabel, { totalUsers: totalRegistered, dau: 0 });
    }

    if (dauSnap) {
      dauSnap.forEach((doc) => {
        const ts = doc.data().startedAt?.toDate ? doc.data().startedAt.toDate() : new Date();
        const label = ts.toLocaleDateString("en-US", { weekday: "short" });
        if (dayMap.has(label)) {
          dayMap.get(label)!.dau += 1;
        }
      });
    }

    const growthData = Array.from(dayMap.entries()).map(([month, data]) => ({
      month,
      totalUsers: data.totalUsers,
      dau: data.dau,
    }));

    return {
      topEvents,
      topScreens,
      growthData,
      dau,
      mau,
      stickiness,
      totalEvents: eventsSnap.size,
    };
  } catch (error) {
    console.error("Error in getAnalytics:", error);
    return { topEvents: [], topScreens: [], growthData: [], dau: 0, mau: 0, stickiness: 0, totalEvents: 0 };
  }
}

export async function getDevices() {
  if (!isAdminConfigured()) {
    return {
      devices: [],
      osVersions: [],
      appVersions: [],
    };
  }

  try {
    const db = adminDb();
    const snap = await db.collection("sessions").orderBy("startedAt", "desc").limit(1000).get();

    const deviceMap = new Map<string, number>();
    const osMap = new Map<string, number>();
    const versionStats = new Map<string, { total: number; crashed: number }>();

    snap.forEach((doc) => {
      const d = doc.data();
      const dev = d.device || "Android Device";
      deviceMap.set(dev, (deviceMap.get(dev) || 0) + 1);

      const os = d.androidVersion ? `Android ${d.androidVersion}` : "Android 14";
      osMap.set(os, (osMap.get(os) || 0) + 1);

      const ver = d.appVersion || "v2.4.0";
      const stats = versionStats.get(ver) || { total: 0, crashed: 0 };
      stats.total += 1;
      if (d.crashed) stats.crashed += 1;
      versionStats.set(ver, stats);
    });

    const devices = Array.from(deviceMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const osVersions = Array.from(osMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const appVersions = Array.from(versionStats.entries()).map(([version, stats]) => ({
      version,
      sessions: stats.total,
      crashFreePercent: stats.total > 0 ? Math.round(((stats.total - stats.crashed) / stats.total) * 1000) / 10 : 100,
    }));

    return {
      devices,
      osVersions,
      appVersions,
    };
  } catch (error) {
    console.error("Error in getDevices:", error);
    return { devices: [], osVersions: [], appVersions: [] };
  }
}

export async function getGeography() {
  if (!isAdminConfigured()) {
    return { countries: [] };
  }

  try {
    const db = adminDb();
    const snap = await db.collection("sessions").orderBy("startedAt", "desc").limit(1000).get();

    const countryMap = new Map<string, number>();
    snap.forEach((doc) => {
      const c = doc.data().country || "IN";
      countryMap.set(c, (countryMap.get(c) || 0) + 1);
    });

    const countries = Array.from(countryMap.entries())
      .map(([code, users]) => ({ code, users }))
      .sort((a, b) => b.users - a.users);

    return { countries };
  } catch (error) {
    console.error("Error in getGeography:", error);
    return { countries: [] };
  }
}
