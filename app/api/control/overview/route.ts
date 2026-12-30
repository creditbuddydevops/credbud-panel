import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { DEFAULT_APP_CONFIG, DEFAULT_BORROW_CONFIG } from "@/lib/controlDefaults";
import { safeErrorMessage } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requirePermission("control:read", req);
  if (auth.response) return auth.response;

  try {
    const { adminDb, adminAuth, isAdminConfigured } = await import("@/lib/firebaseAdmin");
    if (!isAdminConfigured()) {
      return NextResponse.json({ error: "Firebase Admin is not configured" }, { status: 503 });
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
      usersPage,
    ] = await Promise.all([
      db.collection("app_config").doc("global").get(),
      db.collection("borrow_config").doc("global").get(),
      db.collection("festivals").get(),
      db.collection("banners").get(),
      db.collection("ads").get(),
      db.collection("learn_modules").get(),
      db.collection("complaints").where("status", "in", ["open", "in_progress"]).get().catch(() => null),
      db.collection("waitlist").get().catch(() => null),
      db.collection("feature_flags").get().catch(() => null),
      db.collection("admin_audit").orderBy("timestamp", "desc").limit(8).get().catch(() => null),
      adminAuth().listUsers(1000).catch(() => null),
    ]);

    const appConfig = { ...DEFAULT_APP_CONFIG, ...(appConfigSnap.data() || {}) };
    const borrowConfig = { ...DEFAULT_BORROW_CONFIG, ...(borrowConfigSnap.data() || {}) };

    const activeFestivals = festivalsSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((f: any) => f.enabled);

    const activeBanners = bannersSnap.docs.filter((d) => d.data().enabled === true).length;
    const activeAds = adsSnap.docs.filter((d) => d.data().enabled === true).length;
    const publishedLearn = learnSnap.docs.filter((d) => d.data().published === true).length;

    const recentAudit = auditSnap
      ? auditSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
      : [];

    const products = (borrowConfig.products || DEFAULT_BORROW_CONFIG.products) as Record<
      string,
      { comingSoon?: boolean; enabled?: boolean; displayName?: string }
    >;

    return NextResponse.json({
      data: {
        projectId: process.env.FIREBASE_PROJECT_ID || "creditbuddy-main",
        totalUsers: usersPage ? usersPage.users.length : 0,
        maintenanceMode: Boolean(appConfig.maintenanceMode),
        minAppVersionCode: appConfig.minAppVersionCode,
        latestAppVersionName: appConfig.latestAppVersionName,
        activeFestivalCount: activeFestivals.length,
        activeFestivalName: (activeFestivals[0] as any)?.name || null,
        bannersTotal: bannersSnap.size,
        bannersActive: activeBanners,
        adsTotal: adsSnap.size,
        adsActive: activeAds,
        learnTotal: learnSnap.size,
        learnPublished: publishedLearn,
        openComplaints: complaintsOpenSnap ? complaintsOpenSnap.size : 0,
        waitlistTotal: waitlistSnap ? waitlistSnap.size : 0,
        featureFlagsTotal: flagsSnap ? flagsSnap.size : 0,
        borrowProducts: {
          one_day: products.one_day,
          personal: products.personal,
          emergency: products.emergency,
        },
        recentAudit,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load control overview") },
      { status: 500 }
    );
  }
}
