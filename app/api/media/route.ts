import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { type MediaAssetRecord } from "@/lib/media/config";
import { getMediaLimitsConfig } from "@/lib/media/serverConfig";
import { getR2Status } from "@/lib/media/r2";
import { safeErrorMessage } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requirePermission("control:read", req);
  if (auth.response) return auth.response;

  const folder = (req.nextUrl.searchParams.get("folder") || "all").toLowerCase();
  const kind = (req.nextUrl.searchParams.get("kind") || "all").toLowerCase();
  const q = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const [snap, limits] = await Promise.all([
      adminDb().collection("media_assets").orderBy("createdAt", "desc").limit(500).get(),
      getMediaLimitsConfig(),
    ]);

    const allItems: MediaAssetRecord[] = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<MediaAssetRecord, "id">),
    }));

    let totalBytes = 0;
    const byKind: Record<string, number> = {};
    for (const item of allItems) {
      totalBytes += Number(item.sizeBytes || 0);
      byKind[item.kind] = (byKind[item.kind] || 0) + 1;
    }

    const items = allItems.filter((item) => {
      if (folder !== "all" && item.folder !== folder) return false;
      if (kind !== "all" && item.kind !== kind) return false;
      if (q) {
        const hay = `${item.title} ${item.originalName} ${item.alt} ${(item.tags || []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return NextResponse.json({
      data: items,
      stats: {
        totalCount: allItems.length,
        totalBytes,
        quotaBytes: limits.totalQuotaGb * 1024 * 1024 * 1024,
        byKind,
      },
      limits,
      r2: getR2Status(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load media library") },
      { status: 500 }
    );
  }
}
