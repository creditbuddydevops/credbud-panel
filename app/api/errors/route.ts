import { NextRequest, NextResponse } from "next/server";
import { getIssues, getErrorTimeseries } from "@/lib/queries/errors";
import { requirePermission } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const auth = await requirePermission("errors:read", request);
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") || undefined;
  const severity = searchParams.get("severity") || undefined;
  const range = searchParams.get("range") || "24h";
  const summaryOnly = searchParams.get("summary") === "1";

  const [issues, timeseries] = await Promise.all([
    getIssues(status, severity),
    summaryOnly ? Promise.resolve([]) : getErrorTimeseries(range),
  ]);

  return NextResponse.json({ data: { issues, timeseries } });
}
