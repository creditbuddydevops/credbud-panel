import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { getR2Object, isR2Configured } from "@/lib/media/r2";
import { isValidMediaKey } from "@/lib/media/validation";
import { checkRateLimit, getClientIp } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Fallback read-only streaming proxy when R2_PUBLIC_BASE_URL (custom domain) is not configured yet.
 * Validates exact UUID key format, throttles per IP, requires dashboard auth for `documents/`,
 * and streams bytes instead of buffering large files in Node RAM (H-03 fix).
 */
export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`media-public:${ip}`, 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many media requests" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const key = (req.nextUrl.searchParams.get("key") || "").trim();
  if (!isValidMediaKey(key)) {
    return NextResponse.json({ error: "Invalid media key" }, { status: 400 });
  }

  // Require dashboard authentication before serving uploaded PDFs/compliance documents
  if (key.includes("/documents/")) {
    const session = await getServerSession(req);
    if (!session) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
  }

  if (!isR2Configured()) {
    return NextResponse.json({ error: "Media storage unavailable" }, { status: 503 });
  }

  try {
    const obj = await getR2Object(key);
    const stream = obj.Body?.transformToWebStream();
    if (!stream) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const contentType = obj.ContentType || "application/octet-stream";
    const isPdfOrJson = contentType === "application/pdf" || contentType === "application/json";
    const headers: Record<string, string> = {
      "Content-Type": contentType,
      "Cache-Control": key.includes("/documents/")
        ? "private, max-age=300"
        : "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": isPdfOrJson ? "attachment" : "inline",
    };
    if (typeof obj.ContentLength === "number" && obj.ContentLength >= 0) {
      headers["Content-Length"] = String(obj.ContentLength);
    }

    return new NextResponse(stream as ReadableStream, {
      status: 200,
      headers,
    });
  } catch {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }
}
