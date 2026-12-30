import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";

/**
 * Single Unified Firebase Project: creditbuddy-main
 * Matches credbud_app/app/google-services.json and server-side Firebase Admin SDK.
 * Do NOT point this client to a second Firebase project (creditbuddy-teams).
 */
export const firebaseConfig = {
  apiKey:
    process.env.NEXT_PUBLIC_APP_FIREBASE_API_KEY ||
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY ||
    "",
  authDomain:
    process.env.NEXT_PUBLIC_APP_FIREBASE_AUTH_DOMAIN ||
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ||
    "creditbuddy-main.firebaseapp.com",
  projectId:
    process.env.NEXT_PUBLIC_APP_FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    "creditbuddy-main",
  storageBucket:
    process.env.NEXT_PUBLIC_APP_FIREBASE_STORAGE_BUCKET ||
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    "creditbuddy-main.firebasestorage.app",
  messagingSenderId:
    process.env.NEXT_PUBLIC_APP_FIREBASE_MESSAGING_SENDER_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ||
    "749085018510",
  appId:
    process.env.NEXT_PUBLIC_APP_FIREBASE_APP_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID ||
    "",
  measurementId:
    process.env.NEXT_PUBLIC_APP_FIREBASE_MEASUREMENT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID ||
    "",
};

export const isClientFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId
);

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export { signInWithPopup, signInWithEmailAndPassword, signOut };

export const getClientAnalytics = async () => {
  if (typeof window !== "undefined" && firebaseConfig.measurementId) {
    try {
      const { getAnalytics, isSupported } = await import("firebase/analytics");
      if (await isSupported()) {
        return getAnalytics(app);
      }
    } catch {
      return null;
    }
  }
  return null;
};
