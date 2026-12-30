import { NextRequest, NextResponse } from "next/server";
import { getOverviewStats } from "@/lib/queries/overview";
import { requirePermission } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const auth = await requirePermission("analytics:read", request);
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") || "24h";
  const customFrom = searchParams.get("from") || undefined;
  const customTo = searchParams.get("to") || undefined;
  const fresh = searchParams.get("fresh") === "1";

  const data = await getOverviewStats(range, customFrom, customTo, fresh);
  return NextResponse.json({ data });
}
