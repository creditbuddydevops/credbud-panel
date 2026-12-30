import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { FeatureFlagSchema } from "@/lib/schemas";
import { safeErrorMessage, writeAuditLog } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requirePermission("flags:read", req);
  if (auth.response) return auth.response;

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const snap = await adminDb().collection("feature_flags").get();
    const items = snap.docs.map((d) => ({
      key: d.id,
      ...d.data(),
    }));
    return NextResponse.json({ data: items });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to list feature flags") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requirePermission("flags:write", req);
  if (auth.response) return auth.response;

  try {
    const raw = await req.json();
    const parsed = FeatureFlagSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection("feature_flags").doc(parsed.data.key);
    const before = (await ref.get()).data() || null;

    const payload = {
      ...parsed.data,
      updatedBy: auth.session.email,
      updatedAt: new Date().toISOString(),
    };
    await ref.set(payload, { merge: true });

    await writeAuditLog({
      actor: auth.session,
      action: before ? "control.flag.update" : "control.flag.create",
      target: `feature_flags/${parsed.data.key}`,
      summary: `${before ? "Updated" : "Created"} flag '${parsed.data.key}'`,
      before,
      after: payload,
      req,
    });

    return NextResponse.json({ data: payload }, { status: before ? 200 : 201 });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to save feature flag") },
      { status: 500 }
    );
  }
}
