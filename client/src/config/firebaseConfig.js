// client/src/config/firebaseConfig.js

import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore, initializeFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getFunctions } from "firebase/functions"; // <-- 1. Impor getFunctions

const hostingConfig =
  typeof globalThis !== "undefined" && globalThis.__FIREBASE_HOSTING_CONFIG__
    ? globalThis.__FIREBASE_HOSTING_CONFIG__
    : null;

const resolvedApiKey =
  import.meta.env.VITE_FIREBASE_API_KEY || hostingConfig?.apiKey || "";
const resolvedAuthDomain =
  import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || hostingConfig?.authDomain || "";
const resolvedProjectId =
  import.meta.env.VITE_FIREBASE_PROJECT_ID || hostingConfig?.projectId || "";
const resolvedStorageBucket =
  import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || hostingConfig?.storageBucket || "";
const resolvedMessagingSenderId =
  import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || hostingConfig?.messagingSenderId || "";
const resolvedAppId =
  import.meta.env.VITE_FIREBASE_APP_ID || hostingConfig?.appId || "";

export const isFirebaseConfigured = Boolean(
  resolvedApiKey && resolvedProjectId && resolvedAppId
);

// Konfigurasi Firebase dari environment variables atau auto-config Firebase Hosting (/__/firebase/init.json)
export const firebaseConfig = {
  apiKey: resolvedApiKey || "demo-api-key",
  authDomain: resolvedAuthDomain || "demo.firebaseapp.com",
  projectId: resolvedProjectId || "demo-project",
  storageBucket: resolvedStorageBucket || "demo.appspot.com",
  messagingSenderId: resolvedMessagingSenderId || "000000000000",
  appId: resolvedAppId || "1:000000000000:web:0000000000000000000000"
};

if (!isFirebaseConfigured && typeof console !== "undefined") {
  console.warn("[Quizpreet] Firebase env vars (VITE_FIREBASE_*) belum diisi dan konfigurasi Firebase Hosting (/__/firebase/init.json) tidak tersedia. Beberapa fitur autentikasi & database memerlukan konfigurasi Firebase.");
}

// Inisialisasi Firebase (cegah app/duplicate-app)
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Inisialisasi dan ekspor layanan Firebase
export const auth = getAuth(app);

let firestoreDb;
try {
  firestoreDb = initializeFirestore(app, {
    experimentalAutoDetectLongPolling: true,
    ignoreUndefinedProperties: true,
  });
} catch {
  firestoreDb = getFirestore(app);
}
export const db = firestoreDb;

export const storage = getStorage(app);
export const functions = getFunctions(app); // <-- 2. Inisialisasi dan ekspor functions
