import { NextResponse } from "next/server";
import { getUsage } from "@/lib/queries/usage";
import { getServerSession } from "@/lib/auth";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await getUsage();
  return NextResponse.json({ data: result });
}
