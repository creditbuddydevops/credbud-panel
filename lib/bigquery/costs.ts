import { runQuery } from "./client";
import { getBigQueryConfig } from "./config";
import { BqCostSummary } from "./schemas";

export async function getBigQueryCosts(rangeDays: number = 30): Promise<BqCostSummary> {
  const config = getBigQueryConfig();
  if (!config) {
    return {
      totalCostEstimateUsd: 0,
      totalBytesBilled: 0,
      jobCount: 0,
      dailyCosts: [],
      topQueries: [],
    };
  }

  // M-06 fix: sanitize BigQuery region identifier and clamp rangeDays
  const safeLocation = /^[a-zA-Z0-9_-]+$/.test(config.location) ? config.location : "US";
  const clampedDays = Number.isFinite(rangeDays) ? Math.min(90, Math.max(1, Math.trunc(rangeDays))) : 30;

  // Cost calculation based on Google Cloud BigQuery on-demand rate ($6.25 per TiB)
  const RATE_PER_BYTE_USD = 6.25 / (1024 * 1024 * 1024 * 1024);

  const sql = `
    SELECT
      DATE(creation_time) as jobDate,
      COUNT(1) as jobCount,
      SUM(total_bytes_billed) as bytesBilled,
      SUM(total_bytes_billed) * ${RATE_PER_BYTE_USD} as costUsd
    FROM \`region-${safeLocation}\`.INFORMATION_SCHEMA.JOBS_BY_PROJECT
    WHERE creation_time >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL @rangeDays DAY)
      AND job_type = 'QUERY'
    GROUP BY jobDate
    ORDER BY jobDate DESC
  `;

  try {
    const { rows } = await runQuery<any>(sql, {
      params: { rangeDays: clampedDays },
      labels: { app: "pulse", page: "bq_costs" },
    });

    let totalBytesBilled = 0;
    let totalCostEstimateUsd = 0;
    let jobCount = 0;

    const dailyCosts = rows.map((r) => {
      const b = Number(r.bytesBilled || 0);
      const c = Number(r.costUsd || 0);
      const j = Number(r.jobCount || 0);
      totalBytesBilled += b;
      totalCostEstimateUsd += c;
      jobCount += j;

      return {
        date: r.jobDate?.value || String(r.jobDate),
        bytesBilled: b,
        costUsd: Math.round(c * 1000) / 1000,
      };
    });

    // Top 5 queries by bytes billed
    const topSql = `
      SELECT
        query,
        total_bytes_billed as bytesBilled,
        user_email as user,
        creation_time as timestamp,
        total_bytes_billed * ${RATE_PER_BYTE_USD} as estimatedCostUsd
      FROM \`region-${safeLocation}\`.INFORMATION_SCHEMA.JOBS_BY_PROJECT
      WHERE creation_time >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL @rangeDays DAY)
        AND job_type = 'QUERY'
      ORDER BY total_bytes_billed DESC
      LIMIT 5
    `;

    const { rows: topRows } = await runQuery<any>(topSql, {
      params: { rangeDays: clampedDays },
      labels: { app: "pulse", page: "bq_top_queries" },
    });

    const topQueries = topRows.map((q) => ({
      query: (q.query || "").substring(0, 150) + "...",
      bytesBilled: Number(q.bytesBilled || 0),
      estimatedCostUsd: Math.round(Number(q.estimatedCostUsd || 0) * 1000) / 1000,
      user: q.user || "system",
      timestamp: q.timestamp?.value || new Date().toISOString(),
    }));

    return {
      totalCostEstimateUsd: Math.round(totalCostEstimateUsd * 100) / 100,
      totalBytesBilled,
      jobCount,
      dailyCosts,
      topQueries,
    };
  } catch (error: any) {
    console.warn("INFORMATION_SCHEMA cost queries fallback:", error.message);
    return {
      totalCostEstimateUsd: 0,
      totalBytesBilled: 0,
      jobCount: 0,
      dailyCosts: [],
      topQueries: [],
    };
  }
}
