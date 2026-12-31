import { NextRequest, NextResponse } from "next/server";
import { getLogs } from "@/lib/queries/logs";
import { requirePermission } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const auth = await requirePermission("data:read", request);
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const level = searchParams.get("level")?.slice(0, 64) || undefined;
  const tag = searchParams.get("tag")?.slice(0, 64) || undefined;
  const userId = searchParams.get("userId")?.slice(0, 128) || undefined;
  const appVersion = searchParams.get("appVersion")?.slice(0, 32) || undefined;
  const device = searchParams.get("device")?.slice(0, 120) || undefined;
  const text = searchParams.get("text")?.slice(0, 160) || undefined;
  const cursor = searchParams.get("cursor")?.slice(0, 128) || undefined;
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
