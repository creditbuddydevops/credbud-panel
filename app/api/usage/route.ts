import { NextRequest, NextResponse } from "next/server";
import { getUsage } from "@/lib/queries/usage";
import { requirePermission } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const auth = await requirePermission("analytics:read", request);
  if (auth.response) return auth.response;

  const result = await getUsage();
  return NextResponse.json({ data: result });
}
