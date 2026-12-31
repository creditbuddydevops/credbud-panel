import { NextRequest, NextResponse } from "next/server";
import { getUsers } from "@/lib/queries/users";
import { requirePermission } from "@/lib/auth";
import { hasPermission, maskPii } from "@/lib/rbac";

export async function GET(request: NextRequest) {
  const auth = await requirePermission("users:read", request);
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search")?.slice(0, 160) || undefined;
  const cursor = searchParams.get("cursor")?.slice(0, 2048) || undefined;
  const rawLimit = searchParams.get("limit") ? Number(searchParams.get("limit")) : 50;
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(1, rawLimit), 200) : 50;

  const result = await getUsers(search, cursor, limit);
  const canReadPii = hasPermission(auth.session.role, "pii:read");

  if (!canReadPii) {
    result.users = result.users.map((u: any) => ({
      ...u,
      email: u.email && u.email.includes("@") ? maskPii(u.email) : "***",
      phoneNumber: u.phoneNumber ? "******" + String(u.phoneNumber).slice(-4) : undefined,
    }));
  }

  return NextResponse.json(result);
}
