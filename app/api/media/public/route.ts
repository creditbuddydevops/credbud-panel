import { NextRequest, NextResponse } from "next/server";
import { getR2Object, isR2Configured } from "@/lib/media/r2";
import { isValidMediaKey } from "@/lib/media/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Fallback read-only proxy when R2_PUBLIC_BASE_URL (custom domain / r2.dev) is not configured yet.
 * Validates exact UUID key format to block path traversal and enforces nosniff headers.
 */
export async function GET(req: NextRequest) {
  const key = (req.nextUrl.searchParams.get("key") || "").trim();
  if (!isValidMediaKey(key)) {
    return NextResponse.json({ error: "Invalid media key" }, { status: 400 });
  }
  if (!isR2Configured()) {
    return NextResponse.json({ error: "Media storage unavailable" }, { status: 503 });
  }

  try {
    const obj = await getR2Object(key);
    const bytes = await obj.Body?.transformToByteArray();
    if (!bytes) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const contentType = obj.ContentType || "application/octet-stream";
    const isPdfOrJson = contentType === "application/pdf" || contentType === "application/json";

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": isPdfOrJson ? "attachment" : "inline",
      },
    });
  } catch {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }
}
