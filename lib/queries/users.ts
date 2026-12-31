import { adminAuth, adminDb, isAdminConfigured } from "@/lib/firebaseAdmin";
import { timestampToISO } from "@/lib/timeUtils";

export async function getUsers(search?: string, cursor?: string, limit: number = 50) {
  if (!isAdminConfigured()) {
    return { users: [], nextCursor: null, total: 0 };
  }

  try {
    const auth = adminAuth();
    const db = adminDb();

    // Direct search by email / uid / phone if search query is provided
    if (search && search.trim().length > 0) {
      const q = search.trim().slice(0, 160);
      try {
        let userRecord = null;
        if (q.includes("@")) {
          userRecord = await auth.getUserByEmail(q);
        } else if (q.startsWith("+")) {
          userRecord = await auth.getUserByPhoneNumber(q);
        } else {
          userRecord = await auth.getUser(q);
        }

        if (userRecord) {
          return {
            users: [
              {
                uid: userRecord.uid,
                email: userRecord.email || "No email",
                displayName: userRecord.displayName || "User",
                phoneNumber: userRecord.phoneNumber,
                disabled: userRecord.disabled,
                createdAt: userRecord.metadata.creationTime,
                lastSignInTime: userRecord.metadata.lastSignInTime,
                errorCount30d: 0,
              },
            ],
            nextCursor: null,
            total: 1,
          };
        }
      } catch {
        // If exact match not found, fallback to listUsers search
      }
    }

    // List users with page token
    const listResult = await auth.listUsers(limit, cursor);
    const users = listResult.users.map((u) => ({
      uid: u.uid,
      email: u.email || "No email",
      displayName: u.displayName || "User",
      phoneNumber: u.phoneNumber,
      disabled: u.disabled,
      createdAt: u.metadata.creationTime,
      lastSignInTime: u.metadata.lastSignInTime,
      errorCount30d: 0,
    }));

    return {
      users,
      nextCursor: listResult.pageToken || null,
      total: users.length,
    };
  } catch (error) {
    console.error("Error in getUsers:", error);
    return { users: [], nextCursor: null, total: 0 };
  }
}

export async function getUserDetail(uid: string) {
  if (!isAdminConfigured()) return null;

  try {
    const auth = adminAuth();
    const db = adminDb();

    // 1. Auth Record
    const userRecord = await auth.getUser(uid);

    // 2. Last 20 Sessions
    const sessionsSnap = await db
      .collection("sessions")
      .where("userId", "==", uid)
      .orderBy("startedAt", "desc")
      .limit(20)
      .get();

    const sessions = sessionsSnap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        ...d,
        startedAt: timestampToISO(d.startedAt),
        endedAt: d.endedAt ? timestampToISO(d.endedAt) : null,
      };
    });

    // 3. Last 50 Logs
    const logsSnap = await db
      .collection("app_logs")
      .where("userId", "==", uid)
      .orderBy("timestamp", "desc")
      .limit(50)
      .get();

    const logs = logsSnap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        ...d,
        timestamp: timestampToISO(d.timestamp),
      };
    });

    // 4. Last 50 Events
    const eventsSnap = await db
      .collection("events")
      .where("userId", "==", uid)
      .orderBy("timestamp", "desc")
      .limit(50)
      .get();

    const events = eventsSnap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        ...d,
        timestamp: timestampToISO(d.timestamp),
      };
    });

    // 5. Unique devices derived from sessions
    const devicesMap = new Map<string, any>();
    sessions.forEach((s: any) => {
      const key = `${s.device || "Unknown"}_${s.appVersion || "v2.4.0"}`;
      if (!devicesMap.has(key)) {
        devicesMap.set(key, {
          device: s.device || "Unknown Device",
          appVersion: s.appVersion || "v2.4.0",
          androidVersion: s.androidVersion || 34,
          country: s.country || "IN",
          lastSeen: s.startedAt,
        });
      }
    });

    return {
      profile: {
        uid: userRecord.uid,
        email: userRecord.email,
        displayName: userRecord.displayName || "User",
        phoneNumber: userRecord.phoneNumber,
        photoURL: userRecord.photoURL,
        disabled: userRecord.disabled,
        createdAt: userRecord.metadata.creationTime,
        lastLoginAt: userRecord.metadata.lastSignInTime,
        customClaims: userRecord.customClaims || {},
      },
      sessions,
      logs,
      events,
      devices: Array.from(devicesMap.values()),
    };
  } catch (error) {
    console.error("Error in getUserDetail:", error);
    return null;
  }
}
