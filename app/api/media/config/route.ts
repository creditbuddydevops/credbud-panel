import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { getMediaLimitsConfig } from "@/lib/media/serverConfig";
import { safeErrorMessage, writeAuditLog } from "@/lib/security";

export const dynamic = "force-dynamic";

const MediaLimitsSchema = z.object({
  maxImageMb: z.number().min(0.5).max(25),
  maxVideoMb: z.number().min(1).max(100),
  maxDocumentMb: z.number().min(1).max(50),
  maxAudioMb: z.number().min(1).max(25),
  maxLottieKb: z.number().int().min(32).max(2048),
  maxImageWidthPx: z.number().int().min(320).max(8192),
  maxImageHeightPx: z.number().int().min(320).max(8192),
  totalQuotaGb: z.number().min(0.5).max(500),
  allowImages: z.boolean(),
  allowVideos: z.boolean(),
  allowDocuments: z.boolean(),
  allowAudio: z.boolean(),
  allowLottie: z.boolean(),
  autoWebpHint: z.boolean(),
});

export async function GET(req: NextRequest) {
  const auth = await requirePermission("control:read", req);
  if (auth.response) return auth.response;

  const limits = await getMediaLimitsConfig();
  return NextResponse.json({ data: limits });
}

export async function PUT(req: NextRequest) {
  const auth = await requirePermission("settings:manage", req);
  if (auth.response) return auth.response;

  try {
    const raw = await req.json();
    const parsed = MediaLimitsSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid media limit configuration", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const { adminDb } = await import("@/lib/firebaseAdmin");
    await adminDb().collection("media_config").doc("global").set(
      {
        ...parsed.data,
        updatedAt: new Date().toISOString(),
        updatedBy: auth.session.email,
      },
      { merge: true }
    );

    await writeAuditLog({
      actor: auth.session,
      action: "media.config.update",
      target: "media_config/global",
      summary: "Updated Cloudflare R2 upload limits and allowed formats",
      after: parsed.data,
      req,
    });

    return NextResponse.json({ data: parsed.data });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to update media limits") },
      { status: 500 }
    );
  }
}
