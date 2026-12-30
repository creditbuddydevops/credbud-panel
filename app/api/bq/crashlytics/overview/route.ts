import { NextRequest, NextResponse } from "next/server";
import { getCrashlyticsOverview } from "@/lib/bigquery/crashlytics";
import { requirePermission } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requirePermission("errors:read", request);
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const rawDays = Number(searchParams.get("days") || 7);
  const range = Number.isFinite(rawDays) ? Math.min(90, Math.max(1, Math.trunc(rawDays))) : 7;

  const data = await getCrashlyticsOverview(range);
  return NextResponse.json({ data });
}
