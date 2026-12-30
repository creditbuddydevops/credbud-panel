import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { LearnModuleSchema } from "@/lib/schemas";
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
    const parsed = LearnModuleSchema.partial().safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection("learn_modules").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "Module not found" }, { status: 404 });

    const before = snap.data() || null;
    const updates: Record<string, unknown> = {
      ...parsed.data,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.session.email,
    };

    if (parsed.data.questions) {
      updates.questions = parsed.data.questions.map((q) => ({
        ...q,
        correctIndex: Math.min(q.correctIndex, Math.max(0, q.options.length - 1)),
      }));
    }

    await ref.set(updates, { merge: true });

    await writeAuditLog({
      actor: auth.session,
      action: "control.learn.update",
      target: `learn_modules/${id}`,
      summary: `Updated lesson '${(updates as any).title || before?.title || id}'`,
      before: { title: before?.title, published: before?.published, order: before?.order },
      after: { title: updates.title ?? before?.title, published: updates.published ?? before?.published },
      req,
    });

    return NextResponse.json({ data: { id, ...before, ...updates } });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to update learning module") },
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
    const ref = adminDb().collection("learn_modules").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "Module not found" }, { status: 404 });

    const before = snap.data() || null;
    await ref.delete();

    await writeAuditLog({
      actor: auth.session,
      action: "control.learn.delete",
      target: `learn_modules/${id}`,
      summary: `Deleted lesson '${before?.title || id}'`,
      before: { title: before?.title },
      req,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to delete learning module") },
      { status: 500 }
    );
  }
}
