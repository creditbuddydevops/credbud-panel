import { NextRequest, NextResponse } from "next/server";
import { getSessions, getSession as getSingleSession } from "@/lib/queries/sessions";
import { getServerSession } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const sessionId = searchParams.get("sessionId");
  const userId = searchParams.get("userId") || undefined;
  const limit = searchParams.get("limit") ? Number(searchParams.get("limit")) : 50;

  if (sessionId) {
    const single = await getSingleSession(sessionId);
    if (!single) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }
    return NextResponse.json({ data: single });
  }

  const sessions = await getSessions(userId, limit);
  return NextResponse.json({ data: sessions });
}
