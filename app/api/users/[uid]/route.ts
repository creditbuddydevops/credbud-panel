import { NextRequest, NextResponse } from "next/server";
import { getUserDetail } from "@/lib/queries/users";
import { requirePermission } from "@/lib/auth";
import { hasPermission, maskPii } from "@/lib/rbac";
import { UserAdminPatchSchema } from "@/lib/schemas";
import { safeErrorMessage, sanitizeDocId, writeAuditLog } from "@/lib/security";

export async function GET(
  request: NextRequest,
  { params }: { params: { uid: string } }
) {
  const auth = await requirePermission("users:read", request);
  if (auth.response) return auth.response;

  const uid = sanitizeDocId(params.uid);
  if (!uid) {
    return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
  }

  const result = await getUserDetail(uid);
  if (!result) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  // Also fetch live Creditbuddy Firestore user profile document
  let appProfile: Record<string, unknown> | null = null;
  try {
    const { adminDb } = await import("@/lib/firebaseAdmin");
    const snap = await adminDb().collection("users").doc(uid).get();
    if (snap.exists) {
      appProfile = snap.data() || null;
    }
  } catch {
    appProfile = null;
  }

  if (!hasPermission(auth.session.role, "pii:read")) {
    if (result.profile) {
      result.profile.email = result.profile.email ? maskPii(result.profile.email) : undefined;
      result.profile.phoneNumber = result.profile.phoneNumber
        ? `******${String(result.profile.phoneNumber).slice(-4)}`
        : undefined;
    }
    if (appProfile) {
      const masked: Record<string, unknown> = { ...appProfile };
      if (typeof masked.email === "string" && masked.email) {
        masked.email = maskPii(masked.email);
      }
      if (typeof masked.phone === "string" && masked.phone) {
        masked.phone = `******${masked.phone.slice(-4)}`;
      }
      if ("kycJson" in masked) masked.kycJson = "[REDACTED]";
      if ("dob" in masked) masked.dob = "[REDACTED]";
      if ("nameAsPerPan" in masked) masked.nameAsPerPan = "[REDACTED]";
      appProfile = masked;
    }
  }

  return NextResponse.json({ data: { ...result, appProfile } });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { uid: string } }
) {
  const auth = await requirePermission("users:write", request);
  if (auth.response) return auth.response;

  const uid = sanitizeDocId(params.uid);
  if (!uid) {
    return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
  }

  try {
    const raw = await request.json();
    const parsed = UserAdminPatchSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid update payload", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const { adminAuth, adminDb } = await import("@/lib/firebaseAdmin");
    const firebaseAuth = adminAuth();
    const db = adminDb();
    const data = parsed.data;

    const beforeAuth = await firebaseAuth.getUser(uid).catch(() => null);
    const userDocRef = db.collection("users").doc(uid);
    const beforeDoc = (await userDocRef.get()).data() || null;

    if (typeof data.disabled === "boolean") {
      await firebaseAuth.updateUser(uid, { disabled: data.disabled });
    }

    if (data.revokeSessions) {
      await firebaseAuth.revokeRefreshTokens(uid);
    }

    if (data.firestoreUpdates && Object.keys(data.firestoreUpdates).length > 0) {
      await userDocRef.set(
        {
          ...data.firestoreUpdates,
          updatedByAdminAt: new Date().toISOString(),
          updatedByAdminUid: auth.session.uid,
        },
        { merge: true }
      );
    }

    await writeAuditLog({
      actor: auth.session,
      action: "user.admin_update",
      target: `users:${uid}`,
      summary: data.reason || "Updated user account state/limits from dashboard",
      before: {
        disabled: beforeAuth?.disabled ?? null,
        creditLimit: beforeDoc?.creditLimit ?? null,
        oneDayLimit: beforeDoc?.oneDayLimit ?? null,
        emergencyLimit: beforeDoc?.emergencyLimit ?? null,
        coins: beforeDoc?.coins ?? null,
        isFrozen: beforeDoc?.isFrozen ?? null,
        isBanned: beforeDoc?.isBanned ?? null,
      },
      after: {
        disabled: data.disabled ?? beforeAuth?.disabled ?? null,
        revokeSessions: Boolean(data.revokeSessions),
        ...data.firestoreUpdates,
      },
      req: request,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to update user") },
      { status: 500 }
    );
  }
}
