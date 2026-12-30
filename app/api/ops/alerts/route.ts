import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { safeErrorMessage, sanitizeDocId, sanitizeText, writeAuditLog } from "@/lib/security";

export const dynamic = "force-dynamic";

const CreateAlertRuleSchema = z.object({
  name: z.string().min(2).max(120),
  metric: z.enum(["crash_free_pct", "api_failure_rate", "p95_latency_ms", "anr_rate", "fatal_24h", "open_complaints"]),
  operator: z.enum([">", "<", "==", ">="]),
  threshold: z.number().finite().min(0).max(1_000_000),
  windowMin: z.number().int().min(1).max(1440),
  severity: z.enum(["FATAL", "ERROR", "WARN"]),
  channels: z.array(z.enum(["Email", "Slack", "Telegram", "Webhook"])).min(1).max(4).default(["Email"]),
  cooldownMin: z.number().int().min(1).max(1440).default(30),
  enabled: z.boolean().default(true),
});

const PatchAlertRuleSchema = z.object({
  id: z.string().min(1).max(120),
  enabled: z.boolean().optional(),
  name: z.string().min(2).max(120).optional(),
  threshold: z.number().finite().min(0).max(1_000_000).optional(),
  windowMin: z.number().int().min(1).max(1440).optional(),
  severity: z.enum(["FATAL", "ERROR", "WARN"]).optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requirePermission("alerts:read", req);
  if (auth.response) return auth.response;

  try {
    const { adminDb, isAdminConfigured } = await import("@/lib/firebaseAdmin");
    if (!isAdminConfigured()) {
      return NextResponse.json({ data: [] });
    }
    const snap = await adminDb().collection("alert_rules").limit(200).get();
    const rules = snap.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .sort((a: any, b: any) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    return NextResponse.json({ data: rules });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load alert rules") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requirePermission("alerts:write", req);
  if (auth.response) return auth.response;

  try {
    const raw = await req.json();
    const parsed = CreateAlertRuleSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const payload = {
      ...parsed.data,
      name: sanitizeText(parsed.data.name, 120),
      createdAt: now,
      createdBy: auth.session.email,
      updatedAt: now,
      updatedBy: auth.session.email,
    };

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = await adminDb().collection("alert_rules").add(payload);

    await writeAuditLog({
      actor: auth.session,
      action: "alerts.rule.create",
      target: `alert_rules/${ref.id}`,
      summary: `Created alert rule "${payload.name}"`,
      after: payload,
      req,
    });

    return NextResponse.json({ data: { id: ref.id, ...payload } }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to create alert rule") },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requirePermission("alerts:write", req);
  if (auth.response) return auth.response;

  try {
    const raw = await req.json();
    const parsed = PatchAlertRuleSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const docId = sanitizeDocId(parsed.data.id);
    if (!docId) {
      return NextResponse.json({ error: "Invalid rule ID" }, { status: 400 });
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection("alert_rules").doc(docId);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Alert rule not found" }, { status: 404 });
    }

    const before = snap.data() || {};
    const updates: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
      updatedBy: auth.session.email,
    };
    if (typeof parsed.data.enabled === "boolean") updates.enabled = parsed.data.enabled;
    if (parsed.data.name !== undefined) updates.name = sanitizeText(parsed.data.name, 120);
    if (parsed.data.threshold !== undefined) updates.threshold = parsed.data.threshold;
    if (parsed.data.windowMin !== undefined) updates.windowMin = parsed.data.windowMin;
    if (parsed.data.severity !== undefined) updates.severity = parsed.data.severity;

    await ref.set(updates, { merge: true });

    await writeAuditLog({
      actor: auth.session,
      action: "alerts.rule.update",
      target: `alert_rules/${docId}`,
      summary: `Updated alert rule "${String(updates.name || before.name || docId)}"`,
      before,
      after: updates,
      req,
    });

    return NextResponse.json({ data: { id: docId, ...before, ...updates } });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to update alert rule") },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requirePermission("alerts:write", req);
  if (auth.response) return auth.response;

  try {
    const docId = sanitizeDocId(req.nextUrl.searchParams.get("id") || "");
    if (!docId) {
      return NextResponse.json({ error: "Invalid rule ID" }, { status: 400 });
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection("alert_rules").doc(docId);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Alert rule not found" }, { status: 404 });
    }

    const before = snap.data() || null;
    await ref.delete();

    await writeAuditLog({
      actor: auth.session,
      action: "alerts.rule.delete",
      target: `alert_rules/${docId}`,
      summary: `Deleted alert rule "${String(before?.name || docId)}"`,
      before,
      req,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to delete alert rule") },
      { status: 500 }
    );
  }
}
