import { NextRequest, NextResponse } from "next/server";
import { getSessions, getSession as getSingleSession } from "@/lib/queries/sessions";
import { requirePermission } from "@/lib/auth";
import { sanitizeDocId } from "@/lib/security";

export async function GET(request: NextRequest) {
  const auth = await requirePermission("data:read", request);
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const rawSessionId = searchParams.get("sessionId");
  const rawUserId = searchParams.get("userId");
  const rawLimit = Number(searchParams.get("limit") || 50);
  const limit = Number.isFinite(rawLimit) ? Math.min(200, Math.max(1, Math.trunc(rawLimit))) : 50;

  if (rawSessionId) {
    const sessionId = sanitizeDocId(rawSessionId);
    if (!sessionId) {
      return NextResponse.json({ error: "Invalid session ID" }, { status: 400 });
    }
    const single = await getSingleSession(sessionId);
    if (!single) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }
    return NextResponse.json({ data: single });
  }

  const userId = rawUserId ? sanitizeDocId(rawUserId) || undefined : undefined;
  const sessions = await getSessions(userId, limit);
  return NextResponse.json({ data: sessions });
}
