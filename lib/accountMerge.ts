import type { UserRecord } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";

export function isProtectedAccount(
  uid: string,
  authRecord: UserRecord,
  auditorExists: boolean
): boolean {
  const claims = authRecord.customClaims || {};
  return (
    uid === "play_reviewer_readonly" ||
    claims.reviewer === true ||
    claims.admin === true ||
    auditorExists
  );
}

export function getGoogleProviderEmail(authRecord: UserRecord): string {
  const provider = authRecord.providerData.find((p) => p.providerId === "google.com");
  return (provider?.email || "").trim().toLowerCase();
}

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export async function hasFinancialRecords(db: Firestore, uid: string): Promise<boolean> {
  // Fail closed: if either count query fails, treat as having records so we never delete an account with history.
  try {
    const userRef = db.collection("users").doc(uid);
    const [loansSnap, txSnap] = await Promise.all([
      userRef.collection("loans").count().get(),
      userRef.collection("transactions").count().get(),
    ]);
    return loansSnap.data().count > 0 || txSnap.data().count > 0;
  } catch {
    return true;
  }
}

export async function buildMergedProfileFields(
  db: Firestore,
  fromUid: string | null,
  toUid: string,
  authoritative: {
    phone?: string;
    email?: string;
    isPhoneVerified?: boolean;
    displayName?: string;
  }
): Promise<Record<string, unknown>> {
  const [fromSnap, toSnap] = await Promise.all([
    fromUid ? db.collection("users").doc(fromUid).get().catch(() => null) : Promise.resolve(null),
    db.collection("users").doc(toUid).get().catch(() => null),
  ]);

  const fromData = fromSnap?.exists ? fromSnap.data() || {} : {};
  const toData = toSnap?.exists ? toSnap.data() || {} : {};

  const targetName = String(toData.name || "").trim();
  const fromName = String(fromData.name || "").trim();
  const authName = String(authoritative.displayName || "").trim();
  const resolvedName =
    (targetName && targetName !== "Member" ? targetName : "") ||
    (fromName && fromName !== "Member" ? fromName : "") ||
    (authName && authName !== "Member" ? authName : "");

  const targetDob = String(toData.dob || "").trim();
  const fromDob = String(fromData.dob || "").trim();
  const resolvedDob = targetDob || fromDob;

  const merged: Record<string, unknown> = {
    id: toUid,
    uid: toUid,
    lastSyncedAt: Date.now(),
  };
  if (resolvedName) merged.name = resolvedName.slice(0, 120);
  if (resolvedDob) merged.dob = resolvedDob.slice(0, 16);
  if (authoritative.phone) merged.phone = authoritative.phone.slice(0, 24);
  if (authoritative.email) merged.email = authoritative.email.slice(0, 160);
  if (authoritative.isPhoneVerified === true) merged.isPhoneVerified = true;

  return merged;
}

export async function reassignUserReferences(
  db: Firestore,
  fromUid: string,
  toUid: string
): Promise<void> {
  if (!fromUid || !toUid || fromUid === toUid) return;
  for (const col of ["complaints", "waitlist"] as const) {
    try {
      const snap = await db.collection(col).where("userId", "==", fromUid).limit(50).get();
      if (snap.empty) continue;
      const batch = db.batch();
      for (const doc of snap.docs) {
        batch.update(doc.ref, { userId: toUid });
      }
      await batch.commit();
    } catch {
      // Non-fatal reference reassignment; never block verified auth merge
    }
  }
}
