/**
 * One-time bootstrap script to grant top-level Admin role + seed the `auditor/{uid}` document
 * on Firebase project `creditbuddy-main`.
 *
 * Usage (PowerShell):
 *   $env:ADMIN_EMAIL="you@domain.com"
 *   $env:ADMIN_ROLE="Admin"
 *   npx tsx scripts/set-admin.ts
 */
import fs from "fs";
import path from "path";
import * as admin from "firebase-admin";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

async function main() {
  loadEnvLocal();
  const email = process.env.ADMIN_EMAIL;
  const role = process.env.ADMIN_ROLE || "Admin";

  if (!email) {
    console.error("Missing ADMIN_EMAIL env var.");
    process.exit(1);
  }

  const projectId = process.env.FIREBASE_PROJECT_ID || "creditbuddy-main";
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!clientEmail || !privateKey) {
    console.error("Missing FIREBASE_CLIENT_EMAIL or FIREBASE_PRIVATE_KEY.");
    process.exit(1);
  }

  admin.initializeApp({
    credential: admin.credential.cert({ projectId, clientEmail, privateKey }),
    projectId,
  });

  const user = await admin.auth().getUserByEmail(email);
  await admin.auth().setCustomUserClaims(user.uid, {
    ...(user.customClaims || {}),
    admin: true,
    role,
  });

  const now = new Date().toISOString();
  await admin.firestore().collection("auditor").doc(user.uid).set(
    {
      uid: user.uid,
      email: user.email || email,
      displayName: user.displayName || email.split("@")[0],
      role,
      status: "active",
      department: "Leadership",
      invitedByUid: "bootstrap",
      invitedByEmail: "system",
      invitedAt: now,
      joinedAt: now,
      mfaRequired: true,
      updatedAt: now,
    },
    { merge: true }
  );

  console.log(`Granted admin=true role=${role} and seeded auditor/${user.uid} on ${projectId}.`);
  console.log("Sign in at /login and complete 2-step verification enrollment at /verify-2fa.");
}

main().catch((err) => {
  console.error("Failed to bootstrap admin auditor:", err.message);
  process.exit(1);
});
