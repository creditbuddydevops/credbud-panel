import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { hasPermission, maskPii } from "@/lib/rbac";
import { WaitlistUpdateSchema } from "@/lib/schemas";
import { safeErrorMessage, sanitizeDocId, writeAuditLog } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requirePermission("waitlist:read", req);
  if (auth.response) return auth.response;

  const canReadPii = hasPermission(auth.session.role, "pii:read");

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const snap = await adminDb()
      .collection("waitlist")
      .orderBy("createdAt", "desc")
      .limit(300)
      .get();

    const items = snap.docs.map((d) => {
      const data = d.data() || {};
      if (!canReadPii) {
        if (typeof data.email === "string" && data.email) {
          data.email = maskPii(data.email);
        }
        if (typeof data.phone === "string" && data.phone) {
          data.phone = `******${data.phone.slice(-4)}`;
        }
      }
      return { id: d.id, ...data };
    });
    return NextResponse.json({ data: items });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load waitlist") },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requirePermission("waitlist:write", req);
  if (auth.response) return auth.response;

  try {
    const body = await req.json();
    const id = sanitizeDocId(String(body?.id || ""));
    if (!id) return NextResponse.json({ error: "Valid waitlist ID required" }, { status: 400 });

    const parsed = WaitlistUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection("waitlist").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "Entry not found" }, { status: 404 });

    const before = snap.data() || null;
    const updates = {
      ...parsed.data,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.session.email,
    };
    await ref.set(updates, { merge: true });

    await writeAuditLog({
      actor: auth.session,
      action: "control.waitlist.update",
      target: `waitlist/${id}`,
      summary: `Waitlist status set to '${parsed.data.status}'`,
      before: { status: before?.status },
      after: { status: parsed.data.status },
      req,
    });

    return NextResponse.json({ data: { id, ...before, ...updates } });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to update waitlist entry") },
      { status: 500 }
    );
  }
}
