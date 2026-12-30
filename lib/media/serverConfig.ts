import { DEFAULT_MEDIA_LIMITS, type MediaLimitsConfig } from "./config";

export async function getMediaLimitsConfig(): Promise<MediaLimitsConfig> {
  try {
    const { adminDb, isAdminConfigured } = await import("../firebaseAdmin");
    if (!isAdminConfigured()) return DEFAULT_MEDIA_LIMITS;
    const snap = await adminDb().collection("media_config").doc("global").get();
    if (!snap.exists) return DEFAULT_MEDIA_LIMITS;
    return { ...DEFAULT_MEDIA_LIMITS, ...(snap.data() || {}) } as MediaLimitsConfig;
  } catch {
    return DEFAULT_MEDIA_LIMITS;
  }
}
