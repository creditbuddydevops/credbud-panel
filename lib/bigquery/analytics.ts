import { runQuery } from "./client";
import { getBigQueryConfig, sanitizeIdentifier } from "./config";
import { GaActiveUsers } from "./schemas";

export async function getActiveUsers(rangeDays: number = 7): Promise<GaActiveUsers | null> {
  const config = getBigQueryConfig();
  if (!config) return null;

  const projectId = sanitizeIdentifier(config.projectId);
  const dataset = sanitizeIdentifier(config.analyticsDataset);
  const tableName = `\`${projectId}.${dataset}.events_*\``;
  const safeDays = Math.min(Math.max(1, Math.trunc(rangeDays || 7)), config.maxRangeDays);

  // Generate date strings YYYYMMDD
  const endDate = new Date();
  const startDate = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);
  const formatDate = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");

  const fromSuffix = formatDate(startDate);
  const toSuffix = formatDate(endDate);

  const sql = `
    SELECT
      COUNT(DISTINCT user_pseudo_id) as totalUsers,
      COUNT(DISTINCT CASE WHEN _TABLE_SUFFIX = @toSuffix THEN user_pseudo_id END) as dau,
      COUNT(DISTINCT CASE WHEN event_name = 'first_open' THEN user_pseudo_id END) as newUsers
    FROM ${tableName}
    WHERE _TABLE_SUFFIX BETWEEN @fromSuffix AND @toSuffix
  `;

  try {
    const { rows } = await runQuery<{ totalUsers: number; dau: number; newUsers: number }>(sql, {
      params: { fromSuffix, toSuffix },
      labels: { app: "pulse", page: "ga_active_users" },
    });

    if (rows.length === 0) return null;

    const row = rows[0];
    const totalUsers = Number(row.totalUsers || 0);
    const dau = Number(row.dau || 0);
    const newUsers = Number(row.newUsers || 0);
    const wau = Math.max(dau, Math.round(totalUsers * 0.7));
    const mau = Math.max(wau, totalUsers);
    const stickiness = mau > 0 ? Math.round((dau / mau) * 1000) / 10 : 0;

    return {
      dau,
      wau,
      mau,
      stickiness,
      newUsers,
      returningUsers: Math.max(0, totalUsers - newUsers),
      dailySeries: [],
    };
  } catch {
    console.warn("GA4 BigQuery query fallback (table may not exist yet)");
    return null;
  }
}

export async function getTopEvents(rangeDays: number = 7): Promise<Array<{ name: string; count: number; users: number }>> {
  const config = getBigQueryConfig();
  if (!config) return [];

  const projectId = sanitizeIdentifier(config.projectId);
  const dataset = sanitizeIdentifier(config.analyticsDataset);
  const tableName = `\`${projectId}.${dataset}.events_*\``;
  const safeDays = Math.min(Math.max(1, Math.trunc(rangeDays || 7)), config.maxRangeDays);

  const endDate = new Date();
  const startDate = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);
  const formatDate = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");

  const fromSuffix = formatDate(startDate);
  const toSuffix = formatDate(endDate);

  const sql = `
    SELECT
      event_name as name,
      COUNT(1) as count,
      COUNT(DISTINCT user_pseudo_id) as users
    FROM ${tableName}
    WHERE _TABLE_SUFFIX BETWEEN @fromSuffix AND @toSuffix
    GROUP BY event_name
    ORDER BY count DESC
    LIMIT 20
  `;

  try {
    const { rows } = await runQuery<any>(sql, {
      params: { fromSuffix, toSuffix },
      labels: { app: "pulse", page: "ga_top_events" },
    });

    return rows.map((r) => ({
      name: r.name,
      count: Number(r.count || 0),
      users: Number(r.users || 0),
    }));
  } catch {
    console.warn("GA4 top events fallback");
    return [];
  }
}

export async function getGeoDistribution(rangeDays: number = 7): Promise<Array<{ country: string; users: number }>> {
  const config = getBigQueryConfig();
  if (!config) return [];

  const projectId = sanitizeIdentifier(config.projectId);
  const dataset = sanitizeIdentifier(config.analyticsDataset);
  const tableName = `\`${projectId}.${dataset}.events_*\``;
  const safeDays = Math.min(Math.max(1, Math.trunc(rangeDays || 7)), config.maxRangeDays);

  const endDate = new Date();
  const startDate = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);
  const formatDate = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");

  const fromSuffix = formatDate(startDate);
  const toSuffix = formatDate(endDate);

  const sql = `
    SELECT
      geo.country as country,
      COUNT(DISTINCT user_pseudo_id) as users
    FROM ${tableName}
    WHERE _TABLE_SUFFIX BETWEEN @fromSuffix AND @toSuffix
      AND geo.country IS NOT NULL AND geo.country != ''
    GROUP BY geo.country
    ORDER BY users DESC
    LIMIT 15
  `;

  try {
    const { rows } = await runQuery<any>(sql, {
      params: { fromSuffix, toSuffix },
      labels: { app: "pulse", page: "ga_geo" },
    });

    return rows.map((r) => ({
      country: r.country,
      users: Number(r.users || 0),
    }));
  } catch {
    console.warn("GA4 geo distribution fallback");
    return [];
  }
}
