/**
 * Validates relative redirect targets to prevent open redirects, including
 * backslash normalization bypasses (/\evil.com, /%5Cevil.com), double-encoding,
 * and control characters.
 */
export function safeRedirectPath(raw: string | null | undefined, fallback = "/"): string {
  if (!raw || typeof raw !== "string") return fallback;
  let candidate = raw.trim();

  // Reject encoded slashes, backslashes, or control characters (single or double encoded)
  for (let i = 0; i < 2; i++) {
    if (!/^\/(?!\/|\\)[^\u0000-\u001F\u007F\\]*$/.test(candidate)) {
      return fallback;
    }
    try {
      const decoded = decodeURIComponent(candidate);
      if (decoded === candidate) break;
      candidate = decoded;
    } catch {
      return fallback;
    }
  }

  if (!/^\/(?!\/|\\)[^\u0000-\u001F\u007F\\]*$/.test(candidate)) {
    return fallback;
  }

  return raw.trim();
}
