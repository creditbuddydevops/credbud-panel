import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { deleteCached, deleteCachedByPrefix } from "@/lib/cache";
import {
  AppConfigSchema,
  BorrowConfigSchema,
  EarnConfigSchema,
} from "@/lib/schemas";
import {
  DEFAULT_APP_CONFIG,
  DEFAULT_BORROW_CONFIG,
  DEFAULT_EARN_CONFIG,
} from "@/lib/controlDefaults";
import { safeErrorMessage, writeAuditLog } from "@/lib/security";

const SCOPES = {
  app: {
    collection: "app_config",
    docId: "global",
    schema: AppConfigSchema,
    defaults: DEFAULT_APP_CONFIG,
  },
  earn: {
    collection: "earn_config",
    docId: "global",
    schema: EarnConfigSchema,
    defaults: DEFAULT_EARN_CONFIG,
  },
  borrow: {
    collection: "borrow_config",
    docId: "global",
    schema: BorrowConfigSchema,
    defaults: DEFAULT_BORROW_CONFIG,
  },
} as const;

type ScopeKey = keyof typeof SCOPES;

function parseScope(req: NextRequest): ScopeKey | null {
  const scope = req.nextUrl.searchParams.get("scope") || "app";
  if (scope === "app" || scope === "earn" || scope === "borrow") return scope;
  return null;
}

export async function GET(req: NextRequest) {
  const auth = await requirePermission("control:read", req);
  if (auth.response) return auth.response;

  const scope = parseScope(req);
  if (!scope) {
    return NextResponse.json({ error: "Invalid scope parameter" }, { status: 400 });
  }

  try {
    const cfg = SCOPES[scope];
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const snap = await adminDb().collection(cfg.collection).doc(cfg.docId).get();
    const merged = { ...cfg.defaults, ...(snap.data() || {}) };
    return NextResponse.json({ data: merged, updatedAt: snap.data()?.updatedAt || null });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load config") },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  const auth = await requirePermission("control:write", req);
  if (auth.response) return auth.response;

  const scope = parseScope(req);
  if (!scope) {
    return NextResponse.json({ error: "Invalid scope parameter" }, { status: 400 });
  }

  try {
    const cfg = SCOPES[scope];
    const raw = await req.json();
    const parsed = cfg.schema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection(cfg.collection).doc(cfg.docId);
    const before = (await ref.get()).data() || null;

    const payload = {
      ...parsed.data,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.session.email,
    };

    await ref.set(payload, { merge: true });
    deleteCached("control:overview");
    deleteCachedByPrefix("notifications:feed");

    await writeAuditLog({
      actor: auth.session,
      action: `control.${scope}_config.update`,
      target: `${cfg.collection}/${cfg.docId}`,
      summary: `Updated ${scope} remote configuration`,
      before,
      after: payload,
      req,
    });

    if (
      scope === "app" &&
      Boolean(before?.maintenanceMode) !== Boolean((payload as Record<string, unknown>).maintenanceMode)
    ) {
      const enabled = Boolean((payload as Record<string, unknown>).maintenanceMode);
      const { sendAlertEmailToRoles } = await import("@/lib/emailNotifier");
      void sendAlertEmailToRoles({
        roles: ["Owner", "Admin", "Developer", "Support"],
        severity: enabled ? "critical" : "resolved",
        subject: enabled
          ? "[Creditbuddy] Maintenance mode enabled"
          : "[Creditbuddy] Maintenance mode disabled",
        heading: enabled ? "Android app entered maintenance mode" : "Android app returned to live mode",
        summary: enabled
          ? "Users are currently shown the maintenance screen until maintenance mode is disabled."
          : "The maintenance block has been lifted and normal access is restored.",
        details: [
          { label: "Changed by", value: auth.session.email },
          { label: "State", value: enabled ? "Maintenance ON" : "Live" },
        ],
        ctaLabel: "Open UI & festivals",
        ctaPath: "/control/events",
      });
    }

    return NextResponse.json({ data: payload });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to save config") },
      { status: 500 }
    );
  }
}
