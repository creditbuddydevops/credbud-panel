export const DEFAULT_DASHBOARD_URL = "https://panel.creditbuddy.org.in";

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "0.0.0.0", "::1", "[::1]"]);

/**
 * Returns the canonical HTTPS dashboard origin for invite links, email CTAs, and sharing.
 * Always falls back to https://panel.creditbuddy.org.in when unset, malformed, or pointing to localhost.
 */
export function resolveDashboardBaseUrl(raw?: string): string {
  const candidate = (raw ?? process.env.NEXT_PUBLIC_DASHBOARD_URL ?? "").trim().replace(/\/+$/, "");
  if (!candidate) return DEFAULT_DASHBOARD_URL;

  try {
    const parsed = new URL(candidate);
    if (LOCAL_HOSTNAMES.has(parsed.hostname.toLowerCase())) {
      return DEFAULT_DASHBOARD_URL;
    }
    if (parsed.protocol !== "https:") {
      return DEFAULT_DASHBOARD_URL;
    }
    return candidate;
  } catch {
    return DEFAULT_DASHBOARD_URL;
  }
}
