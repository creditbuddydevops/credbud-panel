interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const MAX_CACHE_ENTRIES = 1000;
const store = new Map<string, CacheEntry<unknown>>();

function pruneExpired(now: number) {
  if (store.size < MAX_CACHE_ENTRIES) return;
  for (const [k, entry] of Array.from(store.entries())) {
    if (entry.expiresAt <= now) {
      store.delete(k);
    }
  }
  if (store.size >= MAX_CACHE_ENTRIES) {
    const firstKey = store.keys().next().value;
    if (firstKey !== undefined) store.delete(firstKey);
  }
}

export function getCached<T>(key: string): T | undefined {
  const entry = store.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    store.delete(key);
    return undefined;
  }
  return entry.value as T;
}

export function setCached<T>(key: string, value: T, ttlMs: number): T {
  const now = Date.now();
  pruneExpired(now);
  store.set(key, { value, expiresAt: now + ttlMs });
  return value;
}

export function deleteCached(key: string): void {
  store.delete(key);
}

export function deleteCachedByPrefix(prefix: string): void {
  for (const key of Array.from(store.keys())) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}

export async function withCache<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  bypass = false
): Promise<T> {
  if (!bypass) {
    const hit = getCached<T>(key);
    if (hit !== undefined) return hit;
  }
  const value = await loader();
  return setCached(key, value, ttlMs);
}

/**
 * Shared short-TTL cache for total registered user count so Overview, Control Overview,
 * and other routes do not repeatedly call Firebase Auth listUsers(1000) in parallel.
 */
export async function getTotalUserCount(bypass = false): Promise<number> {
  return withCache(
    "metrics:totalUsers",
    30_000,
    async () => {
      const { adminAuth, adminDb, isAdminConfigured } = await import("./firebaseAdmin");
      if (!isAdminConfigured()) return 0;
      try {
        const userList = await adminAuth().listUsers(1000);
        return userList.users.length;
      } catch {
        try {
          const snap = await adminDb().collection("users").count().get();
          return snap.data().count;
        } catch {
          return 0;
        }
      }
    },
    bypass
  );
}
