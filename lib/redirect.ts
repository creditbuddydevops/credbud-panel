/**
 * Validates relative redirect targets to prevent open redirects, including
 * backslash normalization bypasses (/\evil.com) and control characters.
 */
export function safeRedirectPath(raw: string | null | undefined, fallback = "/"): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!/^\/(?!\/|\\)[^\u0000-\u001F\u007F\\]*$/.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}
