import { NextRequest, NextResponse } from "next/server";
import { getIssue } from "@/lib/queries/errors";
import { requirePermission } from "@/lib/auth";

export async function GET(
  request: NextRequest,
  { params }: { params: { fingerprint: string } }
) {
  const auth = await requirePermission("errors:read", request);
  if (auth.response) return auth.response;

  const issue = await getIssue(params.fingerprint);
  if (!issue) {
    return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  }

  return NextResponse.json({ data: issue });
}
