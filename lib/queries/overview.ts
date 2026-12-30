import { adminDb, isAdminConfigured } from "@/lib/firebaseAdmin";
import { parseTimeRange } from "@/lib/timeUtils";
import { getTotalUserCount, withCache } from "@/lib/cache";

export interface OverviewStatsResult {
  totalUsers: number;
  totalUsersTrend: number;
  activeNow: number;
  activeUsers24h: number;
  crashFreeUsers: number;
  crashFreeTrend: number;
  totalErrors: number;
  errorsTrend: number;
  apiFailureRate: number;
  apiFailureTrend: number;
  apiLatency: { p50: number; p95: number };
  apiLatencyTrend: number;
  crashes: number;
  crashesTrend: number;
  sparklines: {
    users: number[];
    active: number[];
    crashFree: number[];
    crashes: number[];
    errors: number[];
    apiFailure: number[];
    latency: number[];
  };
  errorsOverTime: Array<{ time: string; FATAL: number; ERROR: number; WARN: number }>;
  apiRequestsOverTime: Array<{
    time: string;
    requests: number;
    failureRate: number;
    success: number;
    clientError: number;
    serverError: number;
    latencyP95: number;
  }>;
  versionDonut: Array<{ name: string; value: number; color: string }>;
  topFailingEndpoints: Array<{ endpoint: string; failureRate: number; totalCalls: number; avgLatency: number }>;
  isLiveApproximation?: boolean;
}

function emptyOverviewStats(): OverviewStatsResult {
  return {
    totalUsers: 0,
    totalUsersTrend: 0,
    activeNow: 0,
    activeUsers24h: 0,
    crashFreeUsers: 100,
    crashFreeTrend: 0,
    totalErrors: 0,
    errorsTrend: 0,
    apiFailureRate: 0,
    apiFailureTrend: 0,
    apiLatency: { p50: 0, p95: 0 },
    apiLatencyTrend: 0,
    crashes: 0,
    crashesTrend: 0,
    sparklines: {
      users: [0, 0, 0, 0, 0, 0, 0],
      active: [0, 0, 0, 0, 0, 0, 0],
      crashFree: [100, 100, 100, 100, 100, 100, 100],
      crashes: [0, 0, 0, 0, 0, 0, 0],
      errors: [0, 0, 0, 0, 0, 0, 0],
      apiFailure: [0, 0, 0, 0, 0, 0, 0],
      latency: [0, 0, 0, 0, 0, 0, 0],
    },
    errorsOverTime: [],
    apiRequestsOverTime: [],
    versionDonut: [],
    topFailingEndpoints: [],
    isLiveApproximation: true,
  };
}

export async function getOverviewStats(
  range: string = "24h",
  customFrom?: string,
  customTo?: string,
  bypassCache = false
): Promise<OverviewStatsResult> {
  if (!isAdminConfigured()) {
    return emptyOverviewStats();
  }

  const cacheKey = `stats:overview:${range}:${customFrom || ""}:${customTo || ""}`;
  return withCache(
    cacheKey,
    20_000,
    async () => {
      const { from, to } = parseTimeRange(range, customFrom, customTo);
      const now = new Date();
      const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

      try {
        const db = adminDb();

        // Execute all independent Firestore/Auth queries concurrently with minimal field projections
        const [
          totalUsers,
          presenceSnap,
          active24hSnap,
          errSnap,
          fatalSnap,
          totalSessionsSnap,
          crashedSessionsSnap,
          apiLogsSnap,
          recentSessionsSnap,
          errorLogsSnap,
        ] = await Promise.all([
          getTotalUserCount(bypassCache),
          db.collection("presence").where("lastSeen", ">=", twoMinutesAgo).count().get().catch(() => null),
          db.collection("sessions").where("startedAt", ">=", oneDayAgo).select("userId", "uid").limit(1000).get().catch(() => null),
          db
            .collection("app_logs")
            .where("level", "in", ["ERROR", "FATAL"])
            .where("timestamp", ">=", from)
            .where("timestamp", "<=", to)
            .count()
            .get()
            .catch(() => null),
          db
            .collection("app_logs")
            .where("level", "==", "FATAL")
            .where("timestamp", ">=", from)
            .where("timestamp", "<=", to)
            .count()
            .get()
            .catch(() => null),
          db
            .collection("sessions")
            .where("startedAt", ">=", from)
            .where("startedAt", "<=", to)
            .count()
            .get()
            .catch(() => null),
          db
            .collection("sessions")
            .where("startedAt", ">=", from)
            .where("startedAt", "<=", to)
            .select("crashed")
            .limit(2000)
            .get()
            .catch(() => null),
          db
            .collection("app_logs")
            .where("timestamp", ">=", from)
            .where("timestamp", "<=", to)
            .select("tag", "isFailure", "statusCode", "sampleRate", "durationMs", "url", "timestamp")
            .limit(2000)
            .get()
            .catch(() => null),
          db
            .collection("sessions")
            .orderBy("startedAt", "desc")
            .select("appVersion")
            .limit(200)
            .get()
            .catch(() => null),
          db
            .collection("app_logs")
            .where("level", "in", ["ERROR", "FATAL", "WARN"])
            .where("timestamp", ">=", from)
            .where("timestamp", "<=", to)
            .orderBy("timestamp", "asc")
            .select("level", "timestamp")
            .limit(1000)
            .get()
            .catch(() => null),
        ]);

        const activeNow = presenceSnap ? presenceSnap.data().count : 0;

        let activeUsers24h = activeNow;
        if (active24hSnap) {
          const uids = new Set<string>();
          active24hSnap.forEach((d) => {
            const u = d.data().userId || d.data().uid;
            if (u) uids.add(u);
          });
          activeUsers24h = Math.max(activeNow, uids.size);
        }

        const totalErrors = errSnap ? errSnap.data().count : 0;
        const fatalErrors = fatalSnap ? fatalSnap.data().count : 0;

        let crashFreeUsers = 100;
        const totalSessions = totalSessionsSnap ? totalSessionsSnap.data().count : 0;
        if (totalSessions > 0) {
          const crashedCount = crashedSessionsSnap
            ? crashedSessionsSnap.docs.filter((d) => d.data().crashed === true).length
            : 0;
          crashFreeUsers = Math.max(0, Math.round(((totalSessions - crashedCount) / totalSessions) * 1000) / 10);
        }

        // API Requests & Failures
        let apiFailureRate = 0;
        let p50Latency = 0;
        let p95Latency = 0;
        const topFailingMap = new Map<string, { endpoint: string; failures: number; total: number; durationSum: number }>();
        const apiTimeseriesMap = new Map<
          string,
          {
            time: string;
            requests: number;
            failureRate: number;
            failures: number;
            success: number;
            clientError: number;
            serverError: number;
            latencyP95: number;
          }
        >();
        for (let i = 5; i >= 0; i--) {
          const d = new Date(now.getTime() - i * 60 * 60 * 1000);
          const h = `${d.getHours().toString().padStart(2, "0")}:00`;
          apiTimeseriesMap.set(h, {
            time: h,
            requests: 0,
            failureRate: 0,
            failures: 0,
            success: 0,
            clientError: 0,
            serverError: 0,
            latencyP95: 0,
          });
        }

        if (apiLogsSnap && !apiLogsSnap.empty) {
          let totalEstimatedCalls = 0;
          let totalFailures = 0;
          const latencies: number[] = [];

          apiLogsSnap.forEach((doc) => {
            const data = doc.data();
            if (data.tag !== "API") return;
            const isFail = data.isFailure === true || (data.statusCode && data.statusCode >= 400);
            const sampleRate = data.sampleRate || (isFail ? 1.0 : 0.1);
            const weight = isFail ? 1 : 1 / sampleRate;

            totalEstimatedCalls += weight;
            if (isFail) totalFailures += 1;
            if (data.durationMs) latencies.push(data.durationMs);

            const url = data.url || "unknown_endpoint";
            const current = topFailingMap.get(url) || { endpoint: url, failures: 0, total: 0, durationSum: 0 };
            current.total += weight;
            if (isFail) current.failures += 1;
            current.durationSum += (data.durationMs || 0) * weight;
            topFailingMap.set(url, current);

            const date = data.timestamp?.toDate ? data.timestamp.toDate() : new Date();
            const hourKey = `${date.getHours().toString().padStart(2, "0")}:00`;
            const currApi = apiTimeseriesMap.get(hourKey) || {
              time: hourKey,
              requests: 0,
              failureRate: 0,
              failures: 0,
              success: 0,
              clientError: 0,
              serverError: 0,
              latencyP95: 0,
            };
            currApi.requests += Math.round(weight);
            if (isFail) {
              currApi.failures += 1;
              if (data.statusCode && data.statusCode >= 500) currApi.serverError += 1;
              else currApi.clientError += 1;
            } else {
              currApi.success += 1;
            }
            currApi.failureRate = currApi.requests > 0 ? Math.round((currApi.failures / currApi.requests) * 100) : 0;
            currApi.latencyP95 = data.durationMs || 0;
            apiTimeseriesMap.set(hourKey, currApi);
          });

          if (totalEstimatedCalls > 0) {
            apiFailureRate = Math.round((totalFailures / totalEstimatedCalls) * 1000) / 10;
          }
          if (latencies.length > 0) {
            latencies.sort((a, b) => a - b);
            p50Latency = latencies[Math.floor(latencies.length * 0.5)];
            p95Latency = latencies[Math.floor(latencies.length * 0.95)];
          }
        }

        const topFailingEndpoints = Array.from(topFailingMap.values())
          .map((item) => ({
            endpoint: item.endpoint,
            failureRate: item.total > 0 ? Math.round((item.failures / item.total) * 1000) / 10 : 0,
            totalCalls: Math.round(item.total),
            avgLatency: item.total > 0 ? Math.round(item.durationSum / item.total) : 0,
          }))
          .sort((a, b) => b.failureRate - a.failureRate)
          .slice(0, 5);

        const versionMap = new Map<string, number>();
        if (recentSessionsSnap) {
          recentSessionsSnap.forEach((doc) => {
            const v = doc.data().appVersion || "v2.4.0";
            versionMap.set(v, (versionMap.get(v) || 0) + 1);
          });
        }
        const COLORS = ["#6366F1", "#22D3EE", "#10B981", "#64748B"];
        const versionDonut = Array.from(versionMap.entries()).map(([name, count], i) => ({
          name,
          value: count,
          color: COLORS[i % COLORS.length],
        }));

        const errorTimeseriesMap = new Map<string, { time: string; FATAL: number; ERROR: number; WARN: number }>();
        for (let i = 5; i >= 0; i--) {
          const d = new Date(now.getTime() - i * 60 * 60 * 1000);
          const h = `${d.getHours().toString().padStart(2, "0")}:00`;
          errorTimeseriesMap.set(h, { time: h, FATAL: 0, ERROR: 0, WARN: 0 });
        }

        if (errorLogsSnap) {
          errorLogsSnap.forEach((doc) => {
            const d = doc.data();
            const date = d.timestamp?.toDate ? d.timestamp.toDate() : new Date();
            const hourKey = `${date.getHours().toString().padStart(2, "0")}:00`;
            const currErr = errorTimeseriesMap.get(hourKey) || { time: hourKey, FATAL: 0, ERROR: 0, WARN: 0 };
            if (d.level === "FATAL") currErr.FATAL += 1;
            else if (d.level === "ERROR") currErr.ERROR += 1;
            else if (d.level === "WARN") currErr.WARN += 1;
            errorTimeseriesMap.set(hourKey, currErr);
          });
        }

        const errorsOverTime = Array.from(errorTimeseriesMap.values());
        const apiRequestsOverTime = Array.from(apiTimeseriesMap.values());

        return {
          totalUsers,
          totalUsersTrend: 0,
          activeNow,
          activeUsers24h,
          crashFreeUsers,
          crashFreeTrend: 0,
          totalErrors,
          errorsTrend: 0,
          apiFailureRate,
          apiFailureTrend: 0,
          apiLatency: { p50: p50Latency, p95: p95Latency },
          apiLatencyTrend: 0,
          crashes: fatalErrors,
          crashesTrend: 0,
          sparklines: {
            users: [totalUsers, totalUsers, totalUsers, totalUsers, totalUsers, totalUsers, totalUsers],
            active: [activeNow, activeNow, activeNow, activeNow, activeNow, activeNow, activeNow],
            crashFree: [crashFreeUsers, crashFreeUsers, crashFreeUsers, crashFreeUsers, crashFreeUsers, crashFreeUsers, crashFreeUsers],
            crashes: errorsOverTime.map((v) => v.FATAL),
            errors: errorsOverTime.map((v) => v.FATAL + v.ERROR),
            apiFailure: apiRequestsOverTime.map((v) => v.failureRate),
            latency: apiRequestsOverTime.map((v) => v.latencyP95),
          },
          errorsOverTime,
          apiRequestsOverTime,
          versionDonut,
          topFailingEndpoints,
          isLiveApproximation: false,
        };
      } catch (error) {
        console.error("Error in getOverviewStats:", error);
        return emptyOverviewStats();
      }
    },
    bypassCache
  );
}
