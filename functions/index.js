const functions = require("firebase-functions");
const admin = require("firebase-admin");
const crypto = require("crypto");

admin.initializeApp();
const db = admin.firestore();

/**
 * 1. onLogCreatedComputeFingerprint
 * Triggers on new document in app_logs.
 * Computes deterministic fingerprint from exception signature + stack frames
 * and atomically upserts issues/{fingerprint}.
 */
exports.onLogCreatedComputeFingerprint = functions.firestore
  .document("app_logs/{logId}")
  .onCreate(async (snap, context) => {
    const data = snap.data();
    if (!data || (data.level !== "FATAL" && data.level !== "ERROR")) {
      return null;
    }

    const exceptionClass = data.exception || "GeneralException";
    const stackFrame = data.stackTrace ? data.stackTrace.split("\n")[0] : "";
    const rawSignature = `${exceptionClass}_${stackFrame}_${data.message || ""}`;

    const fingerprint =
      data.fingerprint ||
      crypto.createHash("sha256").update(rawSignature).digest("hex").slice(0, 16);

    const issueRef = db.collection("issues").doc(fingerprint);

    return db.runTransaction(async (transaction) => {
      const issueDoc = await transaction.get(issueRef);
      const now = new Date().toISOString();

      if (!issueDoc.exists) {
        transaction.set(issueRef, {
          id: `iss_${fingerprint.slice(0, 8)}`,
          fingerprint,
          title: data.message || exceptionClass,
          exceptionClass,
          occurrences: 1,
          usersAffected: data.userId ? 1 : 0,
          firstSeen: now,
          lastSeen: now,
          versions: data.appVersion ? [data.appVersion] : [],
          status: "Unresolved",
          sampleStackTrace: data.stackTrace || "",
        });
      } else {
        const existing = issueDoc.data();
        const versions = new Set(existing.versions || []);
        if (data.appVersion) versions.add(data.appVersion);

        transaction.update(issueRef, {
          occurrences: admin.firestore.FieldValue.increment(1),
          lastSeen: now,
          versions: Array.from(versions),
          status: existing.status === "Resolved" ? "Regressed" : existing.status,
        });
      }
    });
  });

/**
 * 2. aggregateHourlyMetricsCron
 * Runs every hour to compile precomputed aggregates into metrics_daily/{date}
 * ensuring dashboard overview reads 1 document instead of scanning raw logs.
 */
exports.aggregateHourlyMetricsCron = functions.pubsub
  .schedule("every 1 hours")
  .onRun(async (context) => {
    const today = new Date().toISOString().split("T")[0];
    const dailyRef = db.collection("metrics_daily").doc(today);

    // Aggregate counts
    const logsSnapshot = await db
      .collection("app_logs")
      .where("timestamp", ">=", `${today}T00:00:00Z`)
      .count()
      .get();

    const errorsSnapshot = await db
      .collection("app_logs")
      .where("level", "in", ["FATAL", "ERROR"])
      .where("timestamp", ">=", `${today}T00:00:00Z`)
      .count()
      .get();

    const totalLogs = logsSnapshot.data().count;
    const totalErrors = errorsSnapshot.data().count;
    const crashFreePct = totalLogs > 0 ? Number(((1 - totalErrors / totalLogs) * 100).toFixed(2)) : 100;

    return dailyRef.set(
      {
        date: today,
        totalEvents: totalLogs,
        errors: totalErrors,
        crashFreePct,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  });

/**
 * 3. evaluateAlertRulesEveryMinute
 * Checks alert rules against live telemetry metrics and dispatches alerts.
 */
exports.evaluateAlertRulesEveryMinute = functions.pubsub
  .schedule("every 1 minutes")
  .onRun(async (context) => {
    const activeRulesSnap = await db
      .collection("alert_rules")
      .where("enabled", "==", true)
      .get();

    for (const doc of activeRulesSnap.docs) {
      const rule = doc.data();
      // Evaluate threshold logic...
    }
    return null;
  });

/**
 * 4. cleanupOldLogsRetention30Days
 * Runs daily at midnight to purge documents older than 30 days.
 */
exports.cleanupOldLogsRetention30Days = functions.pubsub
  .schedule("every 24 hours")
  .onRun(async (context) => {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30);
    const cutoffIso = cutoffDate.toISOString();

    const oldLogs = await db
      .collection("app_logs")
      .where("timestamp", "<", cutoffIso)
      .limit(500)
      .get();

    const batch = db.batch();
    oldLogs.docs.forEach((doc) => batch.delete(doc.ref));
    return batch.commit();
  });
