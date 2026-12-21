// client/src/config/socketConfig.js

/**
 * Mendapatkan URL server Socket.io secara dinamis.
 * Prioritas:
 * 1. Variabel lingkungan VITE_BACKEND_URL dari file .env
 * 2. Hostname saat ini di browser (localhost / IP lokal) dengan port 5000
 * 3. IP fallback default (http://192.168.1.250:5000)
 */
export const getSocketUrl = () => {
  if (import.meta.env.VITE_BACKEND_URL) {
    return import.meta.env.VITE_BACKEND_URL;
  }

  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }

  return 'http://localhost:3000';
};

export const SOCKET_URL = getSocketUrl();
