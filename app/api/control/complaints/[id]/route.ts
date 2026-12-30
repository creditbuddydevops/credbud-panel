import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { deleteCached, deleteCachedByPrefix } from "@/lib/cache";
import { ComplaintUpdateSchema } from "@/lib/schemas";
import { safeErrorMessage, sanitizeDocId, writeAuditLog } from "@/lib/security";

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requirePermission("complaints:write", req);
  if (auth.response) return auth.response;

  const id = sanitizeDocId(params.id);
  if (!id) return NextResponse.json({ error: "Invalid ID" }, { status: 400 });

  try {
    const raw = await req.json();
    const parsed = ComplaintUpdateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection("complaints").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "Complaint not found" }, { status: 404 });

    const before = snap.data() || null;
    const now = new Date().toISOString();
    const updates: Record<string, unknown> = {
      ...parsed.data,
      updatedAt: now,
      handledBy: auth.session.email,
    };

    if (parsed.data.adminReply) {
      updates.repliedAt = now;
      updates.repliedBy = auth.session.email;
    }

    await ref.set(updates, { merge: true });
    deleteCached("control:overview");
    deleteCachedByPrefix("notifications:feed");

    await writeAuditLog({
      actor: auth.session,
      action: "control.complaint.update",
      target: `complaints/${id}`,
      summary: `Updated complaint status to '${parsed.data.status || before?.status}'`,
      before: { status: before?.status, priority: before?.priority },
      after: { status: parsed.data.status ?? before?.status, hasReply: Boolean(parsed.data.adminReply) },
      req,
    });

    if (parsed.data.priority === "urgent" && before?.priority !== "urgent") {
      const { sendAlertEmailToRoles } = await import("@/lib/emailNotifier");
      void sendAlertEmailToRoles({
        roles: ["Owner", "Admin", "Support"],
        severity: "warning",
        subject: `[Urgent complaint] ${String(before?.subject || id).slice(0, 80)}`,
        heading: "Complaint escalated to urgent",
        summary: "A support ticket was marked urgent and needs immediate attention.",
        details: [
          { label: "Ticket", value: String(before?.subject || id) },
          { label: "Status", value: String(parsed.data.status || before?.status || "open") },
          { label: "Escalated by", value: auth.session.email },
        ],
        ctaLabel: "Open complaints inbox",
        ctaPath: "/control/complaints",
      });
    }

    return NextResponse.json({ data: { id, ...before, ...updates } });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to update complaint") },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requirePermission("complaints:write", req);
  if (auth.response) return auth.response;

  const id = sanitizeDocId(params.id);
  if (!id) return NextResponse.json({ error: "Invalid ID" }, { status: 400 });

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection("complaints").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "Complaint not found" }, { status: 404 });

    const before = snap.data() || null;
    await ref.delete();
    deleteCached("control:overview");
    deleteCachedByPrefix("notifications:feed");

    await writeAuditLog({
      actor: auth.session,
      action: "control.complaint.delete",
      target: `complaints/${id}`,
      summary: `Deleted complaint '${before?.subject || id}'`,
      before: { userId: before?.userId, subject: before?.subject },
      req,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to delete complaint") },
      { status: 500 }
    );
  }
}
