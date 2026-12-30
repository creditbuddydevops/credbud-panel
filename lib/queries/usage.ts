import { adminDb, isAdminConfigured } from "@/lib/firebaseAdmin";

export async function getUsage() {
  if (!isAdminConfigured()) {
    return {
      collections: [],
      totalDocCount: 0,
      monthlyCostEstimate: 0,
    };
  }

  try {
    const db = adminDb();
    const collectionNames = ["app_logs", "events", "sessions", "presence", "issues", "feature_flags", "announcements"];
    const collections: Array<{ name: string; count: number; storageMB: number }> = [];
    let totalDocCount = 0;

    for (const name of collectionNames) {
      try {
        const snap = await db.collection(name).count().get();
        const count = snap.data().count;
        totalDocCount += count;
        collections.push({
          name,
          count,
          storageMB: Math.round((count * 0.8) / 1024 * 10) / 10,
        });
      } catch {
        collections.push({ name, count: 0, storageMB: 0 });
      }
    }

    return {
      collections,
      totalDocCount,
      monthlyCostEstimate: Math.max(0, Math.round(((totalDocCount * 0.0000018) + 1.5) * 100) / 100),
    };
  } catch (error) {
    console.error("Error in getUsage:", error);
    return {
      collections: [],
      totalDocCount: 0,
      monthlyCostEstimate: 0,
    };
  }
}
