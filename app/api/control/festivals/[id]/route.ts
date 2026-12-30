import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { FestivalSchema } from "@/lib/schemas";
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
    const parsed = FestivalSchema.partial().safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection("festivals").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "Festival not found" }, { status: 404 });

    const before = snap.data() || null;
    const updates = {
      ...parsed.data,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.session.email,
    };

    await ref.set(updates, { merge: true });

    await writeAuditLog({
      actor: auth.session,
      action: "control.festival.update",
      target: `festivals/${id}`,
      summary: `Updated festival theme '${(updates as any).name || before?.name || id}'`,
      before,
      after: updates,
      req,
    });

    return NextResponse.json({ data: { id, ...before, ...updates } });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to update festival") },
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
    const ref = adminDb().collection("festivals").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "Festival not found" }, { status: 404 });

    const before = snap.data() || null;
    await ref.delete();

    await writeAuditLog({
      actor: auth.session,
      action: "control.festival.delete",
      target: `festivals/${id}`,
      summary: `Deleted festival theme '${before?.name || id}'`,
      before,
      req,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to delete festival") },
      { status: 500 }
    );
  }
}
