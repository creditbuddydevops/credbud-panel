import { NextRequest, NextResponse } from "next/server";
import { getApiHealth } from "@/lib/queries/apiHealth";
import { getServerSession } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") || "24h";

  const result = await getApiHealth(range);
  return NextResponse.json({ data: result });
}
