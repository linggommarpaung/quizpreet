import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { ThemeProvider } from './contexts/ThemeContext';
import { SoundProvider } from './contexts/SoundContext';
import 'katex/dist/katex.min.css';
import './index.css';

const hasBuildFirebaseConfig = Boolean(
  import.meta.env.VITE_FIREBASE_API_KEY &&
  import.meta.env.VITE_FIREBASE_PROJECT_ID &&
  import.meta.env.VITE_FIREBASE_APP_ID
);

// Bila build dibuat tanpa VITE_FIREBASE_* (mis. deploy langsung ke Firebase Hosting),
// ambil konfigurasi web resmi proyek dari reserved URL /__/firebase/init.json.
const loadHostingFirebaseConfig = async () => {
  if (hasBuildFirebaseConfig) return;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timerId = controller ? window.setTimeout(() => controller.abort(), 4000) : null;
  try {
    const response = await fetch('/__/firebase/init.json', {
      cache: 'no-store',
      signal: controller?.signal,
    });
    const contentType = response.headers.get('content-type') || '';
    if (!response.ok || !contentType.includes('application/json')) return;
    const config = await response.json();
    if (config && config.apiKey && config.projectId && config.appId) {
      globalThis.__FIREBASE_HOSTING_CONFIG__ = config;
    }
  } catch {
    // Di luar Firebase Hosting atau jaringan timeout; firebaseConfig.js akan fallback ke peringatan.
  } finally {
    if (timerId !== null) window.clearTimeout(timerId);
  }
};

const bootstrap = async () => {
  await loadHostingFirebaseConfig();
  const { router } = await import('./router.jsx');

  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <ThemeProvider>
        <SoundProvider>
          <RouterProvider router={router} />
        </SoundProvider>
      </ThemeProvider>
    </React.StrictMode>,
  );
};

bootstrap();
