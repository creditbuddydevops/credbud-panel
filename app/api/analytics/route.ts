import { NextRequest, NextResponse } from "next/server";
import { getAnalytics, getGeography } from "@/lib/queries/analytics";
import { requirePermission } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const auth = await requirePermission("analytics:read", request);
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type");
  const range = searchParams.get("range") || "7d";

  if (type === "geography") {
    const geo = await getGeography();
    return NextResponse.json({ data: geo });
  }

  const analytics = await getAnalytics(range);
  return NextResponse.json({ data: analytics });
}
