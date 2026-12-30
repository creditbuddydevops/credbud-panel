import { adminDb, isAdminConfigured } from "@/lib/firebaseAdmin";
import { parseTimeRange, timestampToISO } from "@/lib/timeUtils";

export interface IssueItem {
  id: string;
  fingerprint: string;
  title: string;
  exception: string;
  count: number;
  usersAffected: number;
  firstSeen: string;
  lastSeen: string;
  appVersions: string[];
  status: "unresolved" | "resolved" | "ignored" | "regressed";
  severity: "FATAL" | "ERROR" | "WARN";
}

export async function getIssues(status?: string, severity?: string): Promise<IssueItem[]> {
  if (!isAdminConfigured()) return [];

  try {
    const db = adminDb();
    let query: FirebaseFirestore.Query = db.collection("issues").orderBy("lastSeen", "desc").limit(100);

    if (status && status !== "ALL") {
      query = query.where("status", "==", status.toLowerCase());
    }
    if (severity && severity !== "ALL") {
      query = query.where("severity", "==", severity.toUpperCase());
    }

    const snap = await query.get();
    if (snap.empty) {
      // Fallback: check app_logs with fingerprints if issues collection isn't populated yet
      const logsSnap = await db
        .collection("app_logs")
        .where("level", "in", ["ERROR", "FATAL"])
        .orderBy("timestamp", "desc")
        .limit(100)
        .get();

      const grouped = new Map<string, IssueItem>();
      logsSnap.forEach((doc) => {
        const d = doc.data();
        const fp = d.fingerprint || doc.id.substring(0, 16);
        if (!grouped.has(fp)) {
          grouped.set(fp, {
            id: doc.id,
            fingerprint: fp,
            title: d.exception ? `${d.exception}: ${d.message?.split("\n")[0] || ""}` : d.message || "Unknown Error",
            exception: d.exception || "AppException",
            count: 1,
            usersAffected: 1,
            firstSeen: timestampToISO(d.timestamp),
            lastSeen: timestampToISO(d.timestamp),
            appVersions: [d.appVersion || "v2.4.0"],
            status: "unresolved",
            severity: d.level === "FATAL" ? "FATAL" : "ERROR",
          });
        } else {
          const item = grouped.get(fp)!;
          item.count += 1;
        }
      });
      return Array.from(grouped.values());
    }

    return snap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        fingerprint: d.fingerprint || doc.id,
        title: d.title || d.exception || "Crash Report",
        exception: d.exception || "UnknownException",
        count: d.count || 1,
        usersAffected: d.usersAffected || 1,
        firstSeen: timestampToISO(d.firstSeen),
        lastSeen: timestampToISO(d.lastSeen),
        appVersions: d.appVersions || [],
        status: d.status || "unresolved",
        severity: d.severity || "ERROR",
      };
    });
  } catch (error) {
    console.error("Error in getIssues:", error);
    return [];
  }
}

export async function getIssue(fingerprint: string) {
  if (!isAdminConfigured()) return null;

  try {
    const db = adminDb();
    const docSnap = await db.collection("issues").doc(fingerprint).get();
    
    // Get latest 50 events for this fingerprint from app_logs
    const logsSnap = await db
      .collection("app_logs")
      .where("fingerprint", "==", fingerprint)
      .orderBy("timestamp", "desc")
      .limit(50)
      .get();

    const events: any[] = logsSnap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        ...d,
        timestamp: timestampToISO(d.timestamp),
      };
    });

    // Distributions
    const deviceDist: Record<string, number> = {};
    const versionDist: Record<string, number> = {};
    const osDist: Record<string, number> = {};

    events.forEach((e: any) => {
      if (e.device) deviceDist[e.device] = (deviceDist[e.device] || 0) + 1;
      if (e.appVersion) versionDist[e.appVersion] = (versionDist[e.appVersion] || 0) + 1;
      if (e.androidVersion) osDist[`Android ${e.androidVersion}`] = (osDist[`Android ${e.androidVersion}`] || 0) + 1;
    });

    const issueData = docSnap.exists ? docSnap.data() : null;

    return {
      fingerprint,
      title: issueData?.title || events[0]?.message || "Issue Detail",
      exception: issueData?.exception || events[0]?.exception || "Exception",
      stackTrace: events[0]?.stackTrace || "",
      count: issueData?.count || events.length,
      usersAffected: issueData?.usersAffected || 1,
      firstSeen: timestampToISO(issueData?.firstSeen || events[events.length - 1]?.timestamp),
      lastSeen: timestampToISO(issueData?.lastSeen || events[0]?.timestamp),
      status: issueData?.status || "unresolved",
      events,
      distributions: {
        device: deviceDist,
        version: versionDist,
        os: osDist,
      },
    };
  } catch (error) {
    console.error("Error in getIssue:", error);
    return null;
  }
}

export async function getErrorTimeseries(range: string = "24h") {
  const { from, to } = parseTimeRange(range);
  if (!isAdminConfigured()) return [];

  try {
    const db = adminDb();
    const snap = await db
      .collection("app_logs")
      .where("level", "in", ["ERROR", "FATAL", "WARN"])
      .where("timestamp", ">=", from)
      .where("timestamp", "<=", to)
      .orderBy("timestamp", "asc")
      .limit(2000)
      .get();

    const buckets = new Map<string, { time: string; FATAL: number; ERROR: number; WARN: number }>();
    snap.forEach((doc) => {
      const d = doc.data();
      const date = d.timestamp?.toDate ? d.timestamp.toDate() : new Date();
      const hourKey = `${date.getHours().toString().padStart(2, "0")}:00`;

      const curr = buckets.get(hourKey) || { time: hourKey, FATAL: 0, ERROR: 0, WARN: 0 };
      if (d.level === "FATAL") curr.FATAL += 1;
      else if (d.level === "ERROR") curr.ERROR += 1;
      else if (d.level === "WARN") curr.WARN += 1;
      buckets.set(hourKey, curr);
    });

    return Array.from(buckets.values());
  } catch (error: any) {
    if (!error?.message?.includes("PERMISSION_DENIED")) {
      console.error("Error in getErrorTimeseries:", error?.message || error);
    }
    return [];
  }
}
