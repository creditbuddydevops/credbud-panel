import { NextResponse } from "next/server";
import { safeErrorMessage } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { adminDb, isAdminConfigured } = await import("@/lib/firebaseAdmin");
    if (!isAdminConfigured()) {
      return NextResponse.json({
        data: { maintenanceMode: false, incidents: [], updatedAt: new Date().toISOString() },
      });
    }

    const db = adminDb();
    const [configSnap, incidentsSnap] = await Promise.all([
      db.collection("app_config").doc("global").get().catch(() => null),
      db.collection("incidents").limit(50).get().catch(() => null),
    ]);

    const incidents = incidentsSnap
      ? incidentsSnap.docs
          .map((d) => {
            const data = d.data() || {};
            return {
              id: d.id,
              title: String(data.title || ""),
              impact: String(data.impact || "Minor"),
              status: String(data.status || "Investigating"),
              components: Array.isArray(data.components) ? data.components.map(String) : [],
              startedAt: String(data.startedAt || ""),
              resolvedAt: data.resolvedAt ? String(data.resolvedAt) : null,
              updates: Array.isArray(data.updates)
                ? data.updates.slice(0, 10).map((u: any) => ({
                    timestamp: String(u?.timestamp || ""),
                    status: String(u?.status || ""),
                    message: String(u?.message || ""),
                  }))
                : [],
            };
          })
          .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      : [];

    return NextResponse.json({
      data: {
        maintenanceMode: Boolean(configSnap?.data()?.maintenanceMode),
        incidents,
        updatedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load status") },
      { status: 500 }
    );
  }
}
