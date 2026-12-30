import { NextRequest, NextResponse } from "next/server";
import { IngestionLogSchema } from "@/lib/schemas";
import { z } from "zod";
import crypto from "crypto";
import {
  checkRateLimit,
  getClientIp,
  safeErrorMessage,
  timingSafeEqualStr,
} from "@/lib/security";

const BatchIngestSchema = z.object({
  batch: z.array(IngestionLogSchema).min(1).max(100),
});

export async function POST(req: NextRequest) {
  const validKey = process.env.INGESTION_API_KEY;
  if (!validKey || validKey.length < 16) {
    return NextResponse.json(
      { error: "Telemetry ingestion endpoint is not configured" },
      { status: 503 }
    );
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(`ingest:${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const apiKey = req.headers.get("x-api-key") || "";
  if (!apiKey || !timingSafeEqualStr(apiKey, validKey)) {
    return NextResponse.json({ error: "Invalid ingestion API key" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = BatchIngestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payload format", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const { batch } = parsed.data;
    const processed = batch.map((log) => {
      let fingerprint = log.fingerprint;
      if (!fingerprint && log.exception) {
        const topFrame = log.stackTrace ? log.stackTrace.split("\n")[0] : "";
        const raw = `${log.exception}_${topFrame}`;
        fingerprint = crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16);
      }

      return {
        ...log,
        fingerprint: fingerprint || null,
        receivedAt: new Date().toISOString(),
        timestamp: log.timestamp || new Date().toISOString(),
      };
    });

    const { adminDb, isAdminConfigured } = await import("@/lib/firebaseAdmin");
    if (!isAdminConfigured()) {
      return NextResponse.json({ error: "Storage backend unavailable" }, { status: 503 });
    }

    const db = adminDb();
    const batchOp = db.batch();
    processed.forEach((item) => {
      const docRef = db.collection("app_logs").doc();
      batchOp.set(docRef, item);
    });
    await batchOp.commit();

    return NextResponse.json({
      success: true,
      processedCount: processed.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to process telemetry batch") },
      { status: 500 }
    );
  }
}
