export async function apiFetch<T = any>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    let message = payload?.error || `Request failed (${res.status})`;
    if (Array.isArray(payload?.details) && payload.details.length > 0) {
      const formatted = payload.details
        .slice(0, 3)
        .map((issue: { path?: Array<string | number>; message?: string }) => {
          const field = Array.isArray(issue.path) && issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
          return `${field}${issue.message || "invalid value"}`;
        })
        .join("; ");
      message = `${message} (${formatted})`;
    }
    throw new Error(message);
  }
  return payload as T;
}
