import { NextResponse } from "next/server";
import { getBigQueryClient } from "@/lib/bigquery/client";
import { getBigQueryConfig, isBigQueryConfigured } from "@/lib/bigquery/config";
import { getServerSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isBigQueryConfigured()) {
    return NextResponse.json({
      configured: false,
      message: "BigQuery credentials missing in .env.local",
      datasets: [],
    });
  }

  const bq = getBigQueryClient();
  const config = getBigQueryConfig();

  if (!bq || !config) {
    return NextResponse.json({
      configured: false,
      message: "BigQuery client failed to initialize",
      datasets: [],
    });
  }

  try {
    const [datasets] = await bq.getDatasets();
    const datasetIds = datasets.map((d) => d.id || "");

    const hasCrashlytics = datasetIds.some((id) => id.includes("crashlytics"));
    const hasAnalytics = datasetIds.some((id) => id.includes("analytics"));
    const hasPerformance = datasetIds.some((id) => id.includes("performance"));

    return NextResponse.json({
      configured: true,
      projectId: config.projectId,
      location: config.location,
      totalDatasets: datasets.length,
      datasets: datasetIds,
      integrations: {
        crashlytics: {
          enabled: hasCrashlytics,
          dataset: config.crashlyticsDataset,
          status: hasCrashlytics ? "Connected" : "Pending Firebase Export",
        },
        analytics: {
          enabled: hasAnalytics,
          dataset: config.analyticsDataset,
          status: hasAnalytics ? "Connected" : "Pending Firebase Export",
        },
        performance: {
          enabled: hasPerformance,
          dataset: config.performanceDataset,
          status: hasPerformance ? "Connected" : "Pending Firebase Export",
        },
      },
    });
  } catch (error: any) {
    return NextResponse.json({
      configured: true,
      error: error.message,
      datasets: [],
    });
  }
}
