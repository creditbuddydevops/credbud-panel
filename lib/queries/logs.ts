import { adminDb, isAdminConfigured } from "@/lib/firebaseAdmin";
import { sanitizeDocId } from "@/lib/security";
import { timestampToISO } from "@/lib/timeUtils";

export interface LogFilterParams {
  level?: string;
  tag?: string;
  userId?: string;
  appVersion?: string;
  device?: string;
  statusCode?: number;
  text?: string;
  cursor?: string;
  limit?: number;
}

export async function getLogs(params: LogFilterParams) {
  if (!isAdminConfigured()) {
    return { data: [], nextCursor: null, total: 0 };
  }

  try {
    const db = adminDb();
    const limit = Math.min(params.limit || 50, 200);
    let query: FirebaseFirestore.Query = db.collection("app_logs").orderBy("timestamp", "desc");

    if (params.level && params.level !== "ALL") {
      const levels = params.level.split(",").map((l) => l.trim().toUpperCase());
      if (levels.length === 1) {
        query = query.where("level", "==", levels[0]);
      } else {
        query = query.where("level", "in", levels.slice(0, 10));
      }
    }

    if (params.tag && params.tag !== "ALL") {
      query = query.where("tag", "==", params.tag.slice(0, 64));
    }

    if (params.userId) {
      query = query.where("userId", "==", params.userId.slice(0, 128));
    }

    if (params.appVersion) {
      query = query.where("appVersion", "==", params.appVersion.slice(0, 32));
    }

    if (params.cursor) {
      const safeCursor = sanitizeDocId(params.cursor);
      if (safeCursor) {
        const cursorDoc = await db.collection("app_logs").doc(safeCursor).get();
        if (cursorDoc.exists) {
          query = query.startAfter(cursorDoc);
        }
      }
    }

    query = query.limit(limit);
    const snap = await query.get();

    let logs = snap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        ...d,
        timestamp: timestampToISO(d.timestamp),
      };
    });

    // In-memory free text filtering if requested
    if (params.text) {
      const queryText = params.text.slice(0, 160).toLowerCase();
      logs = logs.filter(
        (log: any) =>
          log.message?.toLowerCase().includes(queryText) ||
          log.tag?.toLowerCase().includes(queryText) ||
          log.url?.toLowerCase().includes(queryText) ||
          log.exception?.toLowerCase().includes(queryText)
      );
    }

    const nextCursor = snap.docs.length === limit ? snap.docs[snap.docs.length - 1].id : null;

    return {
      data: logs,
      nextCursor,
      total: logs.length,
    };
  } catch (error: any) {
    if (!error?.message?.includes("PERMISSION_DENIED")) {
      console.error("Error in getLogs:", error?.message || error);
    }
    return { data: [], nextCursor: null, total: 0 };
  }
}
