import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { deleteCachedByPrefix } from "@/lib/cache";
import { safeErrorMessage, sanitizeDocId, sanitizeText, writeAuditLog } from "@/lib/security";

export const dynamic = "force-dynamic";

const INCIDENT_STATUSES = ["Investigating", "Identified", "Monitoring", "Resolved"] as const;

const CreateIncidentSchema = z.object({
  title: z.string().min(3).max(140),
  impact: z.enum(["Critical", "Major", "Minor"]),
  component: z.string().min(2).max(80),
  message: z.string().min(3).max(500).optional(),
});

const PatchIncidentSchema = z.object({
  id: z.string().min(1).max(120),
  status: z.enum(INCIDENT_STATUSES),
  message: z.string().min(2).max(500),
});

export async function GET(req: NextRequest) {
  const auth = await requirePermission("alerts:read", req);
  if (auth.response) return auth.response;

  try {
    const { adminDb, isAdminConfigured } = await import("@/lib/firebaseAdmin");
    if (!isAdminConfigured()) {
      return NextResponse.json({ data: [] });
    }
    const snap = await adminDb().collection("incidents").limit(100).get();
    const incidents = snap.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .sort((a: any, b: any) => String(b.startedAt || "").localeCompare(String(a.startedAt || "")));

    return NextResponse.json({ data: incidents });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load incidents") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requirePermission("alerts:write", req);
  if (auth.response) return auth.response;

  try {
    const raw = await req.json();
    const parsed = CreateIncidentSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const title = sanitizeText(parsed.data.title, 140);
    const component = sanitizeText(parsed.data.component, 80);
    const message = sanitizeText(
      parsed.data.message || "Investigating elevated error rates on this component.",
      500
    );

    const payload = {
      title,
      impact: parsed.data.impact,
      status: "Investigating" as const,
      components: [component],
      startedAt: now,
      createdBy: auth.session.email,
      updatedAt: now,
      updates: [
        {
          timestamp: now,
          message,
          status: "Investigating",
        },
      ],
    };

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = await adminDb().collection("incidents").add(payload);
    deleteCachedByPrefix("notifications:feed");

    await writeAuditLog({
      actor: auth.session,
      action: "incidents.create",
      target: `incidents/${ref.id}`,
      summary: `Declared ${payload.impact} incident: ${title}`,
      after: payload,
      req,
    });

    const { sendAlertEmailToRoles } = await import("@/lib/emailNotifier");
    void sendAlertEmailToRoles({
      roles:
        payload.impact === "Minor"
          ? ["Owner", "Admin", "Developer"]
          : ["Owner", "Admin", "Developer", "Support"],
      severity: payload.impact === "Critical" ? "critical" : "warning",
      subject: `[Incident] ${payload.impact}: ${title}`,
      heading: title,
      summary: message,
      details: [
        { label: "Impact", value: payload.impact },
        { label: "Component", value: component },
        { label: "Status", value: "Investigating" },
        { label: "Declared by", value: auth.session.email },
      ],
      ctaLabel: "Manage incident",
      ctaPath: "/incidents",
    });

    return NextResponse.json({ data: { id: ref.id, ...payload } }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to declare incident") },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requirePermission("alerts:write", req);
  if (auth.response) return auth.response;

  try {
    const raw = await req.json();
    const parsed = PatchIncidentSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const docId = sanitizeDocId(parsed.data.id);
    if (!docId) {
      return NextResponse.json({ error: "Invalid incident ID" }, { status: 400 });
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection("incidents").doc(docId);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Incident not found" }, { status: 404 });
    }

    const existing = snap.data() || {};
    const now = new Date().toISOString();
    const newUpdate = {
      timestamp: now,
      status: parsed.data.status,
      message: sanitizeText(parsed.data.message, 500),
    };
    const existingUpdates = Array.isArray(existing.updates) ? existing.updates : [];

    const patch: Record<string, unknown> = {
      status: parsed.data.status,
      updatedAt: now,
      updatedBy: auth.session.email,
      updates: [newUpdate, ...existingUpdates].slice(0, 50),
    };
    if (parsed.data.status === "Resolved") {
      patch.resolvedAt = now;
    }

    await ref.set(patch, { merge: true });
    deleteCachedByPrefix("notifications:feed");

    await writeAuditLog({
      actor: auth.session,
      action: "incidents.update",
      target: `incidents/${docId}`,
      summary: `Updated incident "${String(existing.title || docId)}" to ${parsed.data.status}`,
      before: { status: existing.status },
      after: { status: parsed.data.status, message: newUpdate.message },
      req,
    });

    const { sendAlertEmailToRoles } = await import("@/lib/emailNotifier");
    void sendAlertEmailToRoles({
      roles: ["Owner", "Admin", "Developer", "Support"],
      severity: parsed.data.status === "Resolved" ? "resolved" : "info",
      subject: `[Incident ${parsed.data.status}] ${String(existing.title || docId)}`,
      heading: `Incident update: ${String(existing.title || docId)}`,
      summary: newUpdate.message,
      details: [
        { label: "New status", value: parsed.data.status },
        { label: "Previous status", value: String(existing.status || "unknown") },
        { label: "Updated by", value: auth.session.email },
      ],
      ctaLabel: "View incident timeline",
      ctaPath: "/incidents",
    });

    return NextResponse.json({ data: { id: docId, ...existing, ...patch } });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to update incident") },
      { status: 500 }
    );
  }
}
