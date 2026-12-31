import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { deleteR2Object, isR2Configured } from "@/lib/media/r2";
import { safeErrorMessage, sanitizeDocId, sanitizeText, writeAuditLog } from "@/lib/security";

export const dynamic = "force-dynamic";

const MediaPatchSchema = z.object({
  title: z.string().min(1).max(120).optional(),
  alt: z.string().max(220).optional(),
  folder: z
    .enum(["banners", "ads", "learn", "festivals", "wallet", "documents", "videos", "avatars", "general"])
    .optional(),
  tags: z.array(z.string().max(24)).max(10).optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requirePermission("control:write", req);
  if (auth.response) return auth.response;

  const id = sanitizeDocId(params.id);
  if (!id) return NextResponse.json({ error: "Invalid asset ID" }, { status: 400 });

  try {
    const raw = await req.json();
    const parsed = MediaPatchSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid metadata", details: parsed.error.issues }, { status: 400 });
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection("media_assets").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "Asset not found" }, { status: 404 });

    const updates: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    if (parsed.data.title !== undefined) updates.title = sanitizeText(parsed.data.title, 120);
    if (parsed.data.alt !== undefined) updates.alt = sanitizeText(parsed.data.alt, 220);
    if (parsed.data.folder !== undefined) updates.folder = parsed.data.folder;
    if (parsed.data.tags !== undefined) {
      updates.tags = Array.from(
        new Set(parsed.data.tags.map((t) => sanitizeText(t.toLowerCase(), 24)).filter(Boolean))
      );
    }

    await ref.set(updates, { merge: true });
    await writeAuditLog({
      actor: auth.session,
      action: "media.update",
      target: `media_assets/${id}`,
      summary: `Updated media metadata for ${id}`,
      after: updates,
      req,
    });

    return NextResponse.json({ data: { id, ...snap.data(), ...updates } });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to update asset") },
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
  if (!id) return NextResponse.json({ error: "Invalid asset ID" }, { status: 400 });

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection("media_assets").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "Asset not found" }, { status: 404 });

    const data = snap.data() || {};
    const key = String(data.key || "");
    const sizeBytes = Math.max(0, Number(data.sizeBytes || 0));

    // H-05 fix: fail closed if R2 deletion fails so deleted records never leave orphaned public assets
    if (key) {
      if (!isR2Configured()) {
        return NextResponse.json(
          { error: "Media storage unavailable; asset was not deleted." },
          { status: 503 }
        );
      }
      try {
        await deleteR2Object(key);
      } catch (r2Err: unknown) {
        const meta = r2Err as { name?: string; $metadata?: { httpStatusCode?: number } };
        const notFound = meta?.name === "NoSuchKey" || meta?.$metadata?.httpStatusCode === 404;
        if (!notFound) {
          throw r2Err;
        }
      }
    }

    await ref.delete();

    // M-05 fix: decrement atomic storage usage counter
    if (sizeBytes > 0) {
      const usageRef = adminDb().collection("media_config").doc("usage");
      await adminDb()
        .runTransaction(async (tx) => {
          const uSnap = await tx.get(usageRef);
          if (!uSnap.exists) return;
          const current = Math.max(0, Number(uSnap.data()?.totalBytesUsed || 0));
          tx.set(
            usageRef,
            { totalBytesUsed: Math.max(0, current - sizeBytes), updatedAt: new Date().toISOString() },
            { merge: true }
          );
        })
        .catch(() => {});
    }

    await writeAuditLog({
      actor: auth.session,
      action: "media.delete",
      target: `media_assets/${id}`,
      summary: `Deleted media asset '${String(data.title || id)}' from R2`,
      before: { key, sizeBytes: data.sizeBytes, folder: data.folder },
      req,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to delete asset") },
      { status: 500 }
    );
  }
}
