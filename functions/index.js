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

    const exceptionClass = String(data.exception || "GeneralException").trim();
    const stackFrame = data.stackTrace ? String(data.stackTrace).split("\n")[0].trim() : "";
    const msgSnippet = String(data.message || "").slice(0, 120).trim();
    const rawSignature = `${exceptionClass}_${stackFrame}_${msgSnippet}`;

    // H-07 fix: never trust client-supplied fingerprint as Firestore document ID
    const fingerprint = crypto
      .createHash("sha256")
      .update(rawSignature, "utf8")
      .digest("hex")
      .slice(0, 16);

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
 * NOTE: Not yet wired to an alert evaluator engine — kept intentionally no-op until rules schema is finalized.
 */
exports.evaluateAlertRulesEveryMinute = functions.pubsub
  .schedule("every 1 minutes")
  .onRun(async () => {
    return null;
  });

/**
 * 4. cleanupOldLogsRetention30Days
 * Runs daily to purge old app_logs across both ISO string timestamps and Firestore Timestamps.
 */
exports.cleanupOldLogsRetention30Days = functions.pubsub
  .schedule("every 24 hours")
  .onRun(async () => {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30);
    const cutoffIso = cutoffDate.toISOString();
    const cutoffTs = admin.firestore.Timestamp.fromDate(cutoffDate);

    const [isoSnap, tsSnap] = await Promise.all([
      db.collection("app_logs").where("timestamp", "<", cutoffIso).limit(250).get(),
      db.collection("app_logs").where("timestamp", "<", cutoffTs).limit(250).get(),
    ]);

    const seen = new Set();
    const batch = db.batch();
    for (const doc of [...isoSnap.docs, ...tsSnap.docs]) {
      if (seen.has(doc.id)) continue;
      seen.add(doc.id);
      batch.delete(doc.ref);
    }
    if (seen.size === 0) return null;
    return batch.commit();
  });
