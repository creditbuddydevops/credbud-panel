import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { sha256Hex } from "@/lib/mfaCrypto";
import { maskPii } from "@/lib/rbac";
import { checkRateLimit, getClientIp, safeErrorMessage, sanitizeDocId, writeAuditLog } from "@/lib/security";

export async function GET(req: NextRequest) {
  const rl = checkRateLimit(`invite-check:${getClientIp(req)}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many invitation checks. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const rawToken = req.nextUrl.searchParams.get("token") || "";
  if (!/^[a-f0-9]{64}$/.test(rawToken)) {
    return NextResponse.json({ error: "Invalid invitation token" }, { status: 400 });
  }

  try {
    const tokenHash = sha256Hex(rawToken);
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const snap = await adminDb().collection("auditor_invites").doc(tokenHash).get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Invitation not found" }, { status: 404 });
    }

    const d = snap.data() || {};
    if (d.status !== "pending") {
      return NextResponse.json({ error: `Invitation is already ${d.status}` }, { status: 410 });
    }
    if (d.expiresAt && new Date(String(d.expiresAt)).getTime() <= Date.now()) {
      return NextResponse.json({ error: "Invitation link has expired" }, { status: 410 });
    }

    return NextResponse.json({
      data: {
        maskedEmail: maskPii(String(d.email || "")),
        displayName: String(d.displayName || ""),
        role: String(d.role || "Viewer"),
        invitedByEmail: maskPii(String(d.invitedByEmail || "")),
        expiresAt: String(d.expiresAt || ""),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to check invitation") },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requirePermission("team:manage", req);
  if (auth.response) return auth.response;

  const id = sanitizeDocId(req.nextUrl.searchParams.get("id") || "");
  if (!id) return NextResponse.json({ error: "Invalid invite ID" }, { status: 400 });

  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const ref = adminDb().collection("auditor_invites").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "Invite not found" }, { status: 404 });

    const before = snap.data() || {};
    await ref.set({ status: "revoked", revokedAt: new Date().toISOString() }, { merge: true });

    await writeAuditLog({
      actor: auth.session,
      action: "team.invite_revoked",
      target: `auditor_invites:${before.email || id}`,
      summary: `Revoked pending invite for ${before.email || id}`,
      req,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to revoke invite") },
      { status: 500 }
    );
  }
}
