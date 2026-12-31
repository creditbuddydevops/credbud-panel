import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { checkRateLimit, safeErrorMessage, safeRouteOrUrl, sanitizeText, writeAuditLog } from "@/lib/security";

export const dynamic = "force-dynamic";

const ALLOWED_AUDIENCES = ["all", "android_v2", "beta_testers", "inactive_users"] as const;

const SendNotificationSchema = z.object({
  title: z.string().min(2).max(120),
  body: z.string().min(2).max(500),
  targetAudience: z.enum(ALLOWED_AUDIENCES).default("all"),
  deepLink: z
    .string()
    .max(300)
    .refine((v) => safeRouteOrUrl(v), "Invalid deep link URI")
    .optional()
    .or(z.literal("")),
});

export async function GET(req: NextRequest) {
  const auth = await requirePermission("alerts:read", req);
  if (auth.response) return auth.response;

  try {
    const { adminDb, isAdminConfigured } = await import("@/lib/firebaseAdmin");
    if (!isAdminConfigured()) {
      return NextResponse.json({ data: [] });
    }
    const snap = await adminDb().collection("notifications").limit(100).get();
    const notifications = snap.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .sort((a: any, b: any) => String(b.sentAt || "").localeCompare(String(a.sentAt || "")));

    return NextResponse.json({ data: notifications });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load notifications") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requirePermission("notifications:send", req);
  if (auth.response) return auth.response;

  const rl = checkRateLimit(`fcm-send:${auth.session.uid}`, 5, 10 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Notification broadcast rate limit reached. Please wait 10 minutes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const raw = await req.json();
    const parsed = SendNotificationSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const title = sanitizeText(parsed.data.title, 120);
    const body = sanitizeText(parsed.data.body, 500);
    const targetAudience = parsed.data.targetAudience;
    const deepLink = (parsed.data.deepLink || "").trim();
    const now = new Date().toISOString();

    const { adminDb, adminMessaging } = await import("@/lib/firebaseAdmin");

    let fcmMessageId: string | null = null;
    let status: "dispatched" | "failed" = "dispatched";
    let dispatchError: string | null = null;

    try {
      fcmMessageId = await adminMessaging().send({
        topic: targetAudience,
        notification: { title, body },
        ...(deepLink ? { data: { deepLink } } : {}),
      });
    } catch (err) {
      status = "failed";
      dispatchError = safeErrorMessage(err, "FCM topic dispatch failed");
    }

    const record = {
      title,
      body,
      targetAudience,
      deepLink,
      sentAt: now,
      sentBy: auth.session.email,
      status,
      fcmMessageId,
      dispatchError,
      sentCount: status === "dispatched" ? 0 : 0,
      deliveredCount: 0,
      openedCount: 0,
      failedCount: status === "failed" ? 1 : 0,
    };

    const ref = await adminDb().collection("notifications").add(record);

    await writeAuditLog({
      actor: auth.session,
      action: "notifications.fcm.send",
      target: `notifications/${ref.id}`,
      summary: `${status === "dispatched" ? "Submitted" : "Failed"} FCM topic broadcast "${title}" to ${targetAudience}`,
      after: { targetAudience, status, fcmMessageId },
      req,
    });

    if (status === "failed") {
      return NextResponse.json(
        {
          error: dispatchError || "FCM dispatch failed",
          data: { id: ref.id, ...record },
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ data: { id: ref.id, ...record } }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to dispatch notification") },
      { status: 500 }
    );
  }
}
