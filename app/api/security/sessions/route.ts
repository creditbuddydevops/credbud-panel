import { NextRequest, NextResponse } from "next/server";
import { clearSessionCacheForUid, requireSession } from "@/lib/auth";
import { isEmailOtpConfigured } from "@/lib/auditor";
import { generateBackupCodes, hashBackupCode } from "@/lib/mfaCrypto";
import { safeErrorMessage, sanitizeDocId, writeAuditLog } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requireSession(req);
  if (auth.response) return auth.response;

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const db = adminDb();
    const [sessionsSnap, secretSnap, auditorSnap] = await Promise.all([
      db
        .collection("auditor_sessions")
        .where("uid", "==", auth.session.uid)
        .where("revoked", "==", false)
        .get(),
      db.collection("auditor_secrets").doc(auth.session.uid).get(),
      db.collection("auditor").doc(auth.session.uid).get(),
    ]);

    const sessions = sessionsSnap.docs.map((d) => {
      const s = d.data();
      return {
        id: d.id,
        current: d.id === auth.session.mfaSessionId,
        method: s.method,
        ip: s.ip,
        userAgent: s.userAgent,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
      };
    });

    const sec = secretSnap.data() || {};
    const profilePhone = String(auditorSnap.data()?.phone || "");
    const hasPhone = Boolean(sec.mobilePhone || profilePhone);
    return NextResponse.json({
      data: {
        sessions,
        mfa: {
          totpEnabled: Boolean(sec.totpEnabled && sec.encTotpSecret),
          emailOtpEnabled: isEmailOtpConfigured(),
          mobileOtpEnabled: Boolean(sec.mobileOtpEnabled && hasPhone),
          backupCodesRemaining: Array.isArray(sec.backupCodeHashes) ? sec.backupCodeHashes.length : 0,
        },
        integrations: {
          resendEmail: isEmailOtpConfigured(),
          renflairWhatsApp: Boolean(process.env.RENFLAIR_API_KEY),
          ingestApiKey: Boolean(process.env.INGESTION_API_KEY && process.env.INGESTION_API_KEY.length >= 16),
          mfaEncryptionSecret: Boolean(
            (process.env.MFA_ENCRYPTION_KEY || process.env.SESSION_COOKIE_SECRET || "").length >= 16
          ),
        },
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load security status") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireSession(req);
  if (auth.response) return auth.response;

  try {
    const backupCodes = generateBackupCodes(8);
    const hashes = backupCodes.map((c) => hashBackupCode(auth.session.uid, c));

    const { adminDb } = await import("@/lib/firebaseAdmin");
    const db = adminDb();
    await db.collection("auditor_secrets").doc(auth.session.uid).set(
      { backupCodeHashes: hashes },
      { merge: true }
    );
    await db.collection("auditor").doc(auth.session.uid).set(
      { mfa: { backupCodesRemaining: hashes.length }, updatedAt: new Date().toISOString() },
      { merge: true }
    );

    await writeAuditLog({
      actor: auth.session,
      action: "auth.backup_codes_regenerated",
      target: `auditor:${auth.session.uid}`,
      summary: "Regenerated 8 single-use recovery backup codes",
      req,
    });

    return NextResponse.json({ backupCodes });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to regenerate backup codes") },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireSession(req);
  if (auth.response) return auth.response;

  const sessionId = sanitizeDocId(req.nextUrl.searchParams.get("sessionId") || "");
  if (!sessionId) return NextResponse.json({ error: "Invalid session ID" }, { status: 400 });

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection("auditor_sessions").doc(sessionId);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.uid !== auth.session.uid) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }
    await ref.set({ revoked: true, revokedAt: new Date().toISOString() }, { merge: true });
    clearSessionCacheForUid(auth.session.uid);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to revoke session") },
      { status: 500 }
    );
  }
}
