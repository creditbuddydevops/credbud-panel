import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { getTotalUserCount, withCache } from "@/lib/cache";
import { DEFAULT_APP_CONFIG, DEFAULT_BORROW_CONFIG } from "@/lib/controlDefaults";
import { safeErrorMessage } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requirePermission("control:read", req);
  if (auth.response) return auth.response;

  const fresh = req.nextUrl.searchParams.get("fresh") === "1";

  try {
    const data = await withCache(
      "control:overview",
      20_000,
      async () => {
        const { adminDb, isAdminConfigured } = await import("@/lib/firebaseAdmin");
        if (!isAdminConfigured()) {
          throw new Error("ADMIN_NOT_CONFIGURED");
        }

        const db = adminDb();
        const [
          appConfigSnap,
          borrowConfigSnap,
          festivalsSnap,
          bannersSnap,
          adsSnap,
          learnSnap,
          complaintsOpenSnap,
          waitlistSnap,
          flagsSnap,
          auditSnap,
          totalUsers,
        ] = await Promise.all([
          db.collection("app_config").doc("global").get(),
          db.collection("borrow_config").doc("global").get(),
          db.collection("festivals").select("enabled", "name").get().catch(() => null),
          db.collection("banners").select("enabled").get().catch(() => null),
          db.collection("ads").select("enabled").get().catch(() => null),
          db.collection("learn_modules").select("published").get().catch(() => null),
          db.collection("complaints").where("status", "in", ["open", "in_progress"]).count().get().catch(() => null),
          db.collection("waitlist").count().get().catch(() => null),
          db.collection("feature_flags").count().get().catch(() => null),
          db.collection("admin_audit").orderBy("timestamp", "desc").limit(8).get().catch(() => null),
          getTotalUserCount(fresh),
        ]);

        const appConfig = { ...DEFAULT_APP_CONFIG, ...(appConfigSnap.data() || {}) };
        const borrowConfig = { ...DEFAULT_BORROW_CONFIG, ...(borrowConfigSnap.data() || {}) };

        const activeFestivals = festivalsSnap
          ? festivalsSnap.docs
              .map((d) => ({ id: d.id, ...d.data() }))
              .filter((f: any) => f.enabled)
          : [];

        const activeBanners = bannersSnap ? bannersSnap.docs.filter((d) => d.data().enabled === true).length : 0;
        const activeAds = adsSnap ? adsSnap.docs.filter((d) => d.data().enabled === true).length : 0;
        const publishedLearn = learnSnap ? learnSnap.docs.filter((d) => d.data().published === true).length : 0;

        const recentAudit = auditSnap
          ? auditSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
          : [];

        const products = (borrowConfig.products || DEFAULT_BORROW_CONFIG.products) as Record<
          string,
          { comingSoon?: boolean; enabled?: boolean; displayName?: string }
        >;

        return {
          projectId: process.env.FIREBASE_PROJECT_ID || "creditbuddy-main",
          totalUsers,
          maintenanceMode: Boolean(appConfig.maintenanceMode),
          minAppVersionCode: appConfig.minAppVersionCode,
          latestAppVersionName: appConfig.latestAppVersionName,
          activeFestivalCount: activeFestivals.length,
          activeFestivalName: (activeFestivals[0] as any)?.name || null,
          bannersTotal: bannersSnap ? bannersSnap.size : 0,
          bannersActive: activeBanners,
          adsTotal: adsSnap ? adsSnap.size : 0,
          adsActive: activeAds,
          learnTotal: learnSnap ? learnSnap.size : 0,
          learnPublished: publishedLearn,
          openComplaints: complaintsOpenSnap ? complaintsOpenSnap.data().count : 0,
          waitlistTotal: waitlistSnap ? waitlistSnap.data().count : 0,
          featureFlagsTotal: flagsSnap ? flagsSnap.data().count : 0,
          borrowProducts: {
            one_day: products.one_day,
            personal: products.personal,
            emergency: products.emergency,
          },
          recentAudit,
        };
      },
      fresh
    );

    return NextResponse.json({ data });
  } catch (err) {
    if (err instanceof Error && err.message === "ADMIN_NOT_CONFIGURED") {
      return NextResponse.json({ error: "Firebase Admin is not configured" }, { status: 503 });
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load control overview") },
      { status: 500 }
    );
  }
}
