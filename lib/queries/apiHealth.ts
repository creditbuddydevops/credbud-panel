import { adminDb, isAdminConfigured } from "@/lib/firebaseAdmin";
import { parseTimeRange, timestampToISO } from "@/lib/timeUtils";

export async function getApiHealth(range: string = "24h") {
  const { from, to } = parseTimeRange(range);
  if (!isAdminConfigured()) {
    return {
      endpoints: [],
      statusCodeDist: {},
      slowestEndpoints: [],
      overallFailureRate: 0,
      totalRequests: 0,
      p50: 0,
      p95: 0,
      p99: 0,
    };
  }

  try {
    const db = adminDb();
    const snap = await db
      .collection("app_logs")
      .where("tag", "==", "API")
      .where("timestamp", ">=", from)
      .where("timestamp", "<=", to)
      .limit(3000)
      .get();

    const endpointMap = new Map<string, any>();
    const statusCodes: Record<string, number> = {};
    const latencies: number[] = [];
    let totalEstimated = 0;
    let totalFailures = 0;

    snap.forEach((doc) => {
      const d = doc.data();
      const isFail = d.isFailure === true || (d.statusCode && d.statusCode >= 400);
      const sampleRate = d.sampleRate || (isFail ? 1.0 : 0.1);
      const weight = isFail ? 1 : 1 / sampleRate;

      totalEstimated += weight;
      if (isFail) totalFailures += 1;

      if (d.statusCode) {
        const sc = d.statusCode.toString();
        statusCodes[sc] = (statusCodes[sc] || 0) + weight;
      }

      if (d.durationMs) {
        latencies.push(d.durationMs);
      }

      const url = d.url || "unknown_route";
      const ep = endpointMap.get(url) || {
        endpoint: url,
        method: d.method || "GET",
        requests: 0,
        failures: 0,
        durations: [] as number[],
        lastFailure: null as string | null,
        statusCodes: {} as Record<string, number>,
      };

      ep.requests += weight;
      if (isFail) {
        ep.failures += 1;
        ep.lastFailure = timestampToISO(d.timestamp);
      }
      if (d.durationMs) {
        ep.durations.push(d.durationMs);
      }
      if (d.statusCode) {
        const sc = d.statusCode.toString();
        ep.statusCodes[sc] = (ep.statusCodes[sc] || 0) + weight;
      }
      endpointMap.set(url, ep);
    });

    latencies.sort((a, b) => a - b);
    const p50 = latencies[Math.floor(latencies.length * 0.5)] || 0;
    const p95 = latencies[Math.floor(latencies.length * 0.95)] || 0;
    const p99 = latencies[Math.floor(latencies.length * 0.99)] || 0;

    const endpoints = Array.from(endpointMap.values()).map((ep) => {
      ep.durations.sort((a: number, b: number) => a - b);
      const epP50 = ep.durations[Math.floor(ep.durations.length * 0.5)] || 0;
      const epP95 = ep.durations[Math.floor(ep.durations.length * 0.95)] || 0;
      const epP99 = ep.durations[Math.floor(ep.durations.length * 0.99)] || 0;

      return {
        id: ep.endpoint,
        endpoint: ep.endpoint,
        method: ep.method,
        requests: Math.round(ep.requests),
        failureRate: ep.requests > 0 ? Math.round((ep.failures / ep.requests) * 1000) / 10 : 0,
        p50: epP50,
        p95: epP95,
        p99: epP99,
        lastFailure: ep.lastFailure,
      };
    });

    const slowestEndpoints = [...endpoints].sort((a, b) => b.p95 - a.p95).slice(0, 5);

    // Calculate hourly latency buckets
    const hourlyMap = new Map<string, number[]>();
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 60 * 60 * 1000);
      const h = `${d.getHours().toString().padStart(2, "0")}:00`;
      hourlyMap.set(h, []);
    }

    snap.forEach((doc) => {
      const d = doc.data();
      if (d.durationMs) {
        const date = d.timestamp?.toDate ? d.timestamp.toDate() : new Date();
        const hourKey = `${date.getHours().toString().padStart(2, "0")}:00`;
        if (hourlyMap.has(hourKey)) {
          hourlyMap.get(hourKey)!.push(d.durationMs);
        }
      }
    });

    const latencyOverTime = Array.from(hourlyMap.entries()).map(([time, durations]) => {
      durations.sort((a, b) => a - b);
      return {
        time,
        p50: durations.length > 0 ? durations[Math.floor(durations.length * 0.5)] : p50,
        p95: durations.length > 0 ? durations[Math.floor(durations.length * 0.95)] : p95,
        p99: durations.length > 0 ? durations[Math.floor(durations.length * 0.99)] : p99,
      };
    });

    return {
      endpoints,
      statusCodeDist: statusCodes,
      slowestEndpoints,
      overallFailureRate: totalEstimated > 0 ? Math.round((totalFailures / totalEstimated) * 1000) / 10 : 0,
      totalRequests: Math.round(totalEstimated),
      p50,
      p95,
      p99,
      latencyOverTime,
    };
  } catch (error) {
    console.error("Error in getApiHealth:", error);
    return {
      endpoints: [],
      statusCodeDist: {},
      slowestEndpoints: [],
      overallFailureRate: 0,
      totalRequests: 0,
      p50: 0,
      p95: 0,
      p99: 0,
      latencyOverTime: [],
    };
  }
}
