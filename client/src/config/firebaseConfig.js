// client/src/config/firebaseConfig.js

import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getFunctions } from "firebase/functions"; // <-- 1. Impor getFunctions

export const isFirebaseConfigured = Boolean(
  import.meta.env.VITE_FIREBASE_API_KEY &&
  import.meta.env.VITE_FIREBASE_PROJECT_ID &&
  import.meta.env.VITE_FIREBASE_APP_ID
);

// Konfigurasi Firebase dari environment variables (fallback placeholder agar aplikasi tetap bisa boot saat belum dikonfigurasi)
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "demo-api-key",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "demo.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "demo-project",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "demo.appspot.com",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "000000000000",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:000000000000:web:0000000000000000000000"
};

if (!isFirebaseConfigured && typeof console !== "undefined") {
  console.warn("[Quizpreet] Firebase env vars (VITE_FIREBASE_*) belum diisi. Beberapa fitur autentikasi & database memerlukan konfigurasi Firebase.");
}

// Inisialisasi Firebase (cegah app/duplicate-app)
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Inisialisasi dan ekspor layanan Firebase
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const functions = getFunctions(app); // <-- 2. Inisialisasi dan ekspor functions
