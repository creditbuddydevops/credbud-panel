import { z } from "zod";

const bqConfigSchema = z.object({
  projectId: z.string().min(1),
  location: z.string().default("US"),
  clientEmail: z.string().email(),
  privateKey: z.string().min(1),
  crashlyticsDataset: z.string().default("firebase_crashlytics"),
  crashlyticsTablePrefix: z.string().default("creditbuddy_app"),
  analyticsDataset: z.string().default("analytics_creditbuddy"),
  performanceDataset: z.string().default("firebase_performance"),
  firestoreDataset: z.string().optional(),
  maxBytesBilled: z.number().default(5 * 1024 * 1024 * 1024), // 5GB
  maxRangeDays: z.number().default(90),
});

export type BigQueryConfig = z.infer<typeof bqConfigSchema>;

export function getBigQueryConfig(): BigQueryConfig | null {
  const projectId = process.env.BQ_PROJECT_ID || process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  let privateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (!projectId || !clientEmail || !privateKey) {
    return null;
  }

  if (privateKey.includes("\\n")) {
    privateKey = privateKey.replace(/\\n/g, "\n");
  }

  const parsed = bqConfigSchema.safeParse({
    projectId,
    location: process.env.BQ_LOCATION || "US",
    clientEmail,
    privateKey,
    crashlyticsDataset: process.env.BQ_CRASHLYTICS_DATASET || "firebase_crashlytics",
    crashlyticsTablePrefix: process.env.BQ_CRASHLYTICS_TABLE_PREFIX || "creditbuddy_app",
    analyticsDataset: process.env.BQ_ANALYTICS_DATASET || "analytics_creditbuddy",
    performanceDataset: process.env.BQ_PERFORMANCE_DATASET || "firebase_performance",
    firestoreDataset: process.env.BQ_FIRESTORE_DATASET || undefined,
    maxBytesBilled: process.env.BQ_MAX_BYTES_BILLED
      ? Number(process.env.BQ_MAX_BYTES_BILLED)
      : 5 * 1024 * 1024 * 1024,
    maxRangeDays: process.env.BQ_MAX_RANGE_DAYS
      ? Number(process.env.BQ_MAX_RANGE_DAYS)
      : 90,
  });

  if (!parsed.success) {
    console.error(
      "Invalid BigQuery configuration fields:",
      parsed.error.issues.map((i) => i.path.join(".")).filter(Boolean).join(", ")
    );
    return null;
  }

  return parsed.data;
}

export function isBigQueryConfigured(): boolean {
  return getBigQueryConfig() !== null;
}

/** Sanitize table identifiers to avoid injection */
export function sanitizeIdentifier(identifier: string): string {
  if (!/^[A-Za-z0-9_\-\.]+$/.test(identifier)) {
    throw new Error(`Invalid BigQuery identifier: ${identifier}`);
  }
  return identifier;
}
