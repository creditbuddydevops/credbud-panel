/**
 * Pulse Seed Script
 * Run with: npx ts-node scripts/seedData.ts
 * Inserts realistic initial data into Firestore collections (users, issues, alert_rules, feature_flags, config)
 */
import * as admin from "firebase-admin";

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

async function seed() {
  console.log("🚀 Seeding Pulse Firestore database...");

  // 1. App Config
  await db.collection("config").doc("app").set({
    maintenanceMode: false,
    minVersion: "v2.2.0",
    message: "CredBud is operating normally across all services.",
    updatedAt: new Date().toISOString(),
  });
  console.log("✅ Seeded config/app");

  // 2. Feature Flags
  const flags = [
    {
      key: "enable_biometric_quick_login",
      description: "Allows users to sign in with Fingerprint/Face Unlock on Android 10+",
      type: "boolean",
      value: true,
      rolloutPercent: 100,
      environments: ["production", "staging", "dev"],
      updatedBy: "alex.admin@pulse.dev",
      updatedAt: new Date().toISOString(),
    },
    {
      key: "new_upi_autopay_flow_v2",
      description: "Direct recurring mandate setup via NPCI UPI Intent",
      type: "boolean",
      value: true,
      rolloutPercent: 25,
      environments: ["production", "staging"],
      updatedBy: "priya@credbud.dev",
      updatedAt: new Date().toISOString(),
    },
  ];

  for (const flag of flags) {
    await db.collection("feature_flags").doc(flag.key).set(flag);
  }
  console.log("✅ Seeded feature_flags");

  // 3. Alert Rules
  await db.collection("alert_rules").doc("high_crash_rate").set({
    name: "High Crash Rate Alert",
    metric: "crash_free_pct",
    operator: "<",
    threshold: 99.0,
    windowMin: 15,
    severity: "FATAL",
    channels: ["Email", "Slack"],
    enabled: true,
    cooldownMin: 30,
  });
  console.log("✅ Seeded alert_rules");

  console.log("🎉 Seeding completed successfully!");
}

seed().catch(console.error);
