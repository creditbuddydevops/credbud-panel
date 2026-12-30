import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { LearnModuleSchema } from "@/lib/schemas";
import { safeErrorMessage, writeAuditLog } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requirePermission("control:read", req);
  if (auth.response) return auth.response;

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const snap = await adminDb().collection("learn_modules").orderBy("order", "asc").get();
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return NextResponse.json({ data: items });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to list learning modules") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requirePermission("control:write", req);
  if (auth.response) return auth.response;

  try {
    const raw = await req.json();
    const parsed = LearnModuleSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const questions = parsed.data.questions.map((q) => ({
      ...q,
      correctIndex: Math.min(q.correctIndex, Math.max(0, q.options.length - 1)),
    }));

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const now = new Date().toISOString();
    const docData = {
      ...parsed.data,
      questions,
      createdAt: now,
      updatedAt: now,
      updatedBy: auth.session.email,
    };

    const ref = await adminDb().collection("learn_modules").add(docData);

    await writeAuditLog({
      actor: auth.session,
      action: "control.learn.create",
      target: `learn_modules/${ref.id}`,
      summary: `Created lesson '${docData.title}' (${questions.length} quiz questions)`,
      after: { title: docData.title, category: docData.category, published: docData.published },
      req,
    });

    return NextResponse.json({ data: { id: ref.id, ...docData } }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to create learning module") },
      { status: 500 }
    );
  }
}
