import { NextRequest, NextResponse } from "next/server";
import { withCache } from "@/lib/cache";
import { checkRateLimit, getClientIp, safeErrorMessage } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const rl = checkRateLimit(`public-status:${getClientIp(req)}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many status requests" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    // M-03 fix: cache public status for 30s to prevent unauthenticated Firestore read spikes
    const data = await withCache("public:status", 30_000, async () => {
      const { adminDb, isAdminConfigured } = await import("@/lib/firebaseAdmin");
      if (!isAdminConfigured()) {
        return { maintenanceMode: false, incidents: [], updatedAt: new Date().toISOString() };
      }

      const db = adminDb();
      const [configSnap, incidentsSnap] = await Promise.all([
        db.collection("app_config").doc("global").get().catch(() => null),
        db.collection("incidents").limit(50).get().catch(() => null),
      ]);

      const incidents = incidentsSnap
        ? incidentsSnap.docs
            .map((d) => {
              const dData = d.data() || {};
              return {
                id: d.id,
                title: String(dData.title || ""),
                impact: String(dData.impact || "Minor"),
                status: String(dData.status || "Investigating"),
                components: Array.isArray(dData.components) ? dData.components.map(String) : [],
                startedAt: String(dData.startedAt || ""),
                resolvedAt: dData.resolvedAt ? String(dData.resolvedAt) : null,
                updates: Array.isArray(dData.updates)
                  ? dData.updates.slice(0, 10).map((u: Record<string, unknown>) => ({
                      timestamp: String(u?.timestamp || ""),
                      status: String(u?.status || ""),
                      message: String(u?.message || ""),
                    }))
                  : [],
              };
            })
            .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
        : [];

      return {
        maintenanceMode: Boolean(configSnap?.data()?.maintenanceMode),
        incidents,
        updatedAt: new Date().toISOString(),
      };
    });

    return NextResponse.json(
      { data },
      { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load status") },
      { status: 500 }
    );
  }
}
