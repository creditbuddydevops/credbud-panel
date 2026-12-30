import { NextRequest, NextResponse } from "next/server";
import { getDevices } from "@/lib/queries/analytics";
import { requirePermission } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const auth = await requirePermission("analytics:read", request);
  if (auth.response) return auth.response;

  const result = await getDevices();
  return NextResponse.json({ data: result });
}
