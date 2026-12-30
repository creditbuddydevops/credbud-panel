import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { deleteCached } from "@/lib/cache";
import { AdSlotSchema } from "@/lib/schemas";
import { safeErrorMessage, writeAuditLog } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requirePermission("control:read", req);
  if (auth.response) return auth.response;

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const snap = await adminDb().collection("ads").orderBy("priority", "desc").get();
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return NextResponse.json({ data: items });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to list ad slots") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requirePermission("control:write", req);
  if (auth.response) return auth.response;

  try {
    const raw = await req.json();
    const parsed = AdSlotSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const now = new Date().toISOString();
    const docData = {
      ...parsed.data,
      impressions: 0,
      completions: 0,
      createdAt: now,
      updatedAt: now,
      updatedBy: auth.session.email,
    };

    const ref = await adminDb().collection("ads").add(docData);
    deleteCached("control:overview");

    await writeAuditLog({
      actor: auth.session,
      action: "control.ad.create",
      target: `ads/${ref.id}`,
      summary: `Created ad slot '${docData.title}' (${docData.sponsor})`,
      after: docData,
      req,
    });

    return NextResponse.json({ data: { id: ref.id, ...docData } }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to create ad slot") },
      { status: 500 }
    );
  }
}
