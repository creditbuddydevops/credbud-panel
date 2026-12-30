import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { deleteCached } from "@/lib/cache";
import { BannerSchema } from "@/lib/schemas";
import { safeErrorMessage, sanitizeDocId, writeAuditLog } from "@/lib/security";

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requirePermission("control:write", req);
  if (auth.response) return auth.response;

  const id = sanitizeDocId(params.id);
  if (!id) return NextResponse.json({ error: "Invalid ID" }, { status: 400 });

  try {
    const raw = await req.json();
    const parsed = BannerSchema.partial().safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection("banners").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "Banner not found" }, { status: 404 });

    const before = snap.data() || null;
    const updates = {
      ...parsed.data,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.session.email,
    };

    await ref.set(updates, { merge: true });
    deleteCached("control:overview");

    await writeAuditLog({
      actor: auth.session,
      action: "control.banner.update",
      target: `banners/${id}`,
      summary: `Updated banner '${(updates as any).title || before?.title || id}'`,
      before,
      after: updates,
      req,
    });

    return NextResponse.json({ data: { id, ...before, ...updates } });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to update banner") },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requirePermission("control:write", req);
  if (auth.response) return auth.response;

  const id = sanitizeDocId(params.id);
  if (!id) return NextResponse.json({ error: "Invalid ID" }, { status: 400 });

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection("banners").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "Banner not found" }, { status: 404 });

    const before = snap.data() || null;
    await ref.delete();
    deleteCached("control:overview");

    await writeAuditLog({
      actor: auth.session,
      action: "control.banner.delete",
      target: `banners/${id}`,
      summary: `Deleted banner '${before?.title || id}'`,
      before,
      req,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to delete banner") },
      { status: 500 }
    );
  }
}
