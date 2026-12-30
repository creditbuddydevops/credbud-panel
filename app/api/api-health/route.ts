import { NextRequest, NextResponse } from "next/server";
import { getApiHealth } from "@/lib/queries/apiHealth";
import { requirePermission } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const auth = await requirePermission("analytics:read", request);
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") || "24h";

  const result = await getApiHealth(range);
  return NextResponse.json({ data: result });
}
