import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { deleteCached } from "@/lib/cache";
import { BannerSchema } from "@/lib/schemas";
import { safeErrorMessage, writeAuditLog } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requirePermission("control:read", req);
  if (auth.response) return auth.response;

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const snap = await adminDb().collection("banners").orderBy("priority", "desc").get();
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return NextResponse.json({ data: items });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to list banners") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requirePermission("control:write", req);
  if (auth.response) return auth.response;

  try {
    const raw = await req.json();
    const parsed = BannerSchema.safeParse(raw);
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
      clicks: 0,
      createdAt: now,
      updatedAt: now,
      updatedBy: auth.session.email,
    };
    const ref = await adminDb().collection("banners").add(docData);
    deleteCached("control:overview");

    await writeAuditLog({
      actor: auth.session,
      action: "control.banner.create",
      target: `banners/${ref.id}`,
      summary: `Created banner '${docData.title}' (${docData.placement})`,
      after: docData,
      req,
    });

    return NextResponse.json({ data: { id: ref.id, ...docData } }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to create banner") },
      { status: 500 }
    );
  }
}
