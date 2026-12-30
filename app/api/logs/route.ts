import { NextRequest, NextResponse } from "next/server";
import { getLogs } from "@/lib/queries/logs";
import { requirePermission } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const auth = await requirePermission("data:read", request);
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const level = searchParams.get("level") || undefined;
  const tag = searchParams.get("tag") || undefined;
  const userId = searchParams.get("userId") || undefined;
  const appVersion = searchParams.get("appVersion") || undefined;
  const device = searchParams.get("device") || undefined;
  const text = searchParams.get("text") || undefined;
  const cursor = searchParams.get("cursor") || undefined;
  const rawLimit = searchParams.get("limit") ? Number(searchParams.get("limit")) : 50;
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(1, rawLimit), 200) : 50;

  const result = await getLogs({
    level,
    tag,
    userId,
    appVersion,
    device,
    text,
    cursor,
    limit,
  });

  return NextResponse.json(result);
}
