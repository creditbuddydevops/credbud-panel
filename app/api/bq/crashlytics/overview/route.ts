import { NextResponse } from "next/server";
import { getCrashlyticsOverview } from "@/lib/bigquery/crashlytics";
import { getServerSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const range = searchParams.get("days") ? Number(searchParams.get("days")) : 7;

  const data = await getCrashlyticsOverview(range);
  return NextResponse.json({ data });
}
