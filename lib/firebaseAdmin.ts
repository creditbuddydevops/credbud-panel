import * as admin from "firebase-admin";

let app: admin.app.App | undefined;

export function isAdminConfigured(): boolean {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) return true;
  return Boolean(
    process.env.FIREBASE_PROJECT_ID &&
    process.env.FIREBASE_CLIENT_EMAIL &&
    process.env.FIREBASE_PRIVATE_KEY &&
    process.env.FIREBASE_PRIVATE_KEY.length > 50
  );
}

export function getFirebaseAdminApp(): admin.app.App {
  if (admin.apps.length > 0 && admin.apps[0]) {
    return admin.apps[0];
  }

  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      app = admin.initializeApp({
        credential: admin.credential.cert(parsed),
        projectId: parsed.project_id || "creditbuddy-main",
      });
      return app;
    } catch {
      // Continue to individual env vars
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID || "creditbuddy-main";
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY
    ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n")
    : undefined;

  if (clientEmail && privateKey && privateKey.length > 50) {
    app = admin.initializeApp({
      credential: admin.credential.cert({
        projectId,
        clientEmail,
        privateKey,
      }),
      projectId,
    });
  } else if (
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    // L-03 fix: fail closed at production runtime instead of silently falling back to default credentials
    throw new Error("Firebase Admin credentials are not configured.");
  } else {
    // Build phase / local dev fallback without credentials
    app = admin.initializeApp({
      projectId,
    });
  }

  return app;
}

export const adminDb = () => getFirebaseAdminApp().firestore();
export const adminAuth = () => getFirebaseAdminApp().auth();
export const adminMessaging = () => getFirebaseAdminApp().messaging();
