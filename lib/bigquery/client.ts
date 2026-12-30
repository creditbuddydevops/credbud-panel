import { BigQuery } from "@google-cloud/bigquery";
import { getBigQueryConfig, isBigQueryConfigured } from "./config";

let bqClientInstance: BigQuery | null = null;

// In-memory cache for BigQuery queries
const queryCache = new Map<string, { data: any; expiry: number; bytesProcessed: number }>();

export interface QueryResult<T> {
  rows: T[];
  bytesProcessed: number;
  durationMs: number;
  fromCache: boolean;
}

export function getBigQueryClient(): BigQuery | null {
  if (bqClientInstance) return bqClientInstance;

  const config = getBigQueryConfig();
  if (!config) return null;

  bqClientInstance = new BigQuery({
    projectId: config.projectId,
    credentials: {
      client_email: config.clientEmail,
      private_key: config.privateKey,
    },
    location: config.location,
  });

  return bqClientInstance;
}

export interface RunQueryOptions {
  params?: Record<string, any>;
  dryRun?: boolean;
  maximumBytesBilled?: number;
  cacheTTLSeconds?: number;
  labels?: Record<string, string>;
}

export async function runQuery<T = any>(
  query: string,
  options: RunQueryOptions = {}
): Promise<QueryResult<T>> {
  const config = getBigQueryConfig();
  if (!config) {
    throw new Error("BigQuery is not configured. Add BigQuery credentials in .env.local.");
  }

  const bq = getBigQueryClient();
  if (!bq) {
    throw new Error("Failed to initialize BigQuery client.");
  }

  const {
    params = {},
    dryRun = false,
    maximumBytesBilled = config.maxBytesBilled,
    cacheTTLSeconds = 300, // 5 min default
    labels = { app: "pulse", page: "general" },
  } = options;

  // Check cache for non-dry-run queries
  const cacheKey = `${query}::${JSON.stringify(params)}`;
  if (!dryRun && cacheTTLSeconds > 0) {
    const cached = queryCache.get(cacheKey);
    if (cached && Date.now() < cached.expiry) {
      return {
        rows: cached.data,
        bytesProcessed: cached.bytesProcessed,
        durationMs: 0,
        fromCache: true,
      };
    }
  }

  const startTime = Date.now();

  const queryOptions = {
    query,
    params,
    location: config.location,
    maximumBytesBilled: String(maximumBytesBilled),
    dryRun,
    labels,
  };

  try {
    const [rows, queryJob] = await bq.query(queryOptions);
    const durationMs = Date.now() - startTime;
    const metadata = (queryJob as any)?.metadata || {};
    const totalBytesBilled = Number(metadata.statistics?.query?.totalBytesBilled || 0);

    // Save to cache
    if (!dryRun && cacheTTLSeconds > 0) {
      queryCache.set(cacheKey, {
        data: rows,
        expiry: Date.now() + cacheTTLSeconds * 1000,
        bytesProcessed: totalBytesBilled,
      });
    }

    return {
      rows: rows as T[],
      bytesProcessed: totalBytesBilled,
      durationMs,
      fromCache: false,
    };
  } catch (error: any) {
    const msg = error.message || "";

    if (msg.includes("Not found: Table") || msg.includes("Not found: Dataset")) {
      throw new Error(`BigQuery dataset or export table does not exist yet. Enable BigQuery export in Firebase Console.`);
    }

    if (msg.includes("Access Denied") || msg.includes("permission")) {
      throw new Error("BigQuery access denied. Ensure the service account has roles 'BigQuery Job User' and 'BigQuery Data Viewer'.");
    }

    if (msg.includes("bytes billed limit exceeded")) {
      throw new Error("Query exceeded the configured maximum bytes billed safety threshold (5 GB). Please narrow your date range.");
    }

    throw new Error(`BigQuery query error: ${msg}`);
  }
}
