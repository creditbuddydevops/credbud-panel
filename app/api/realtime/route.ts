import { NextRequest, NextResponse } from "next/server";
import { getRealtimeData } from "@/lib/queries/realtime";
import { requirePermission } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const auth = await requirePermission("analytics:read", request);
  if (auth.response) return auth.response;

  const result = await getRealtimeData();
  return NextResponse.json({ data: result });
}
