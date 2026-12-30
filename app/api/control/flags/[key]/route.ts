import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { FeatureFlagSchema } from "@/lib/schemas";
import { safeErrorMessage, sanitizeDocId, writeAuditLog } from "@/lib/security";

export async function PATCH(
  req: NextRequest,
  { params }: { params: { key: string } }
) {
  const auth = await requirePermission("flags:write", req);
  if (auth.response) return auth.response;

  const key = sanitizeDocId(params.key);
  if (!key) return NextResponse.json({ error: "Invalid flag key" }, { status: 400 });

  try {
    const raw = await req.json();
    const parsed = FeatureFlagSchema.partial().safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection("feature_flags").doc(key);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "Flag not found" }, { status: 404 });

    const before = snap.data() || null;
    const updates = {
      ...parsed.data,
      key,
      updatedBy: auth.session.email,
      updatedAt: new Date().toISOString(),
    };
    await ref.set(updates, { merge: true });

    await writeAuditLog({
      actor: auth.session,
      action: "control.flag.update",
      target: `feature_flags/${key}`,
      summary: `Updated feature flag '${key}'`,
      before,
      after: updates,
      req,
    });

    return NextResponse.json({ data: { ...before, ...updates } });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to update feature flag") },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { key: string } }
) {
  const auth = await requirePermission("flags:write", req);
  if (auth.response) return auth.response;

  const key = sanitizeDocId(params.key);
  if (!key) return NextResponse.json({ error: "Invalid flag key" }, { status: 400 });

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection("feature_flags").doc(key);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "Flag not found" }, { status: 404 });

    const before = snap.data() || null;
    await ref.delete();

    await writeAuditLog({
      actor: auth.session,
      action: "control.flag.delete",
      target: `feature_flags/${key}`,
      summary: `Deleted feature flag '${key}'`,
      before,
      req,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to delete feature flag") },
      { status: 500 }
    );
  }
}
