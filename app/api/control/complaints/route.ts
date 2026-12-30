import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { safeErrorMessage } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requirePermission("complaints:read", req);
  if (auth.response) return auth.response;

  const statusFilter = req.nextUrl.searchParams.get("status") || "all";

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const snap = await adminDb()
      .collection("complaints")
      .orderBy("createdAt", "desc")
      .limit(200)
      .get();

    let items = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as any[];
    if (statusFilter !== "all") {
      items = items.filter((item) => item.status === statusFilter);
    }

    return NextResponse.json({ data: items });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load complaints") },
      { status: 500 }
    );
  }
}
