import { NextRequest, NextResponse } from "next/server";
import { getBigQueryCosts } from "@/lib/bigquery/costs";
import { requirePermission } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requirePermission("settings:manage", request);
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const rawDays = Number(searchParams.get("days") || 30);
  const range = Number.isFinite(rawDays) ? Math.min(90, Math.max(1, Math.trunc(rawDays))) : 30;

  const data = await getBigQueryCosts(range);
  return NextResponse.json({ data });
}
