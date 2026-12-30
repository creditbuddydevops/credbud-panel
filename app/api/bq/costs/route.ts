import { NextResponse } from "next/server";
import { getBigQueryCosts } from "@/lib/bigquery/costs";
import { getServerSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const range = searchParams.get("days") ? Number(searchParams.get("days")) : 30;

  const data = await getBigQueryCosts(range);
  return NextResponse.json({ data });
}
