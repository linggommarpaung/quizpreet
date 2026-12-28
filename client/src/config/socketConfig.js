// client/src/config/socketConfig.js
// Mengambil URL server backend (Express + Socket.IO) dari environment variable `VITE_BACKEND_URL`.

/**
 * Menormalkan nilai URL backend agar aman dipakai Socket.IO maupun fetch:
 * - Menghapus spasi & trailing slash
 * - Menghapus akhiran `/socket.io` bila ikut tertulis
 * - Menambahkan `https://` bila protokol belum disertakan
 */
export const normalizeBackendUrl = (rawUrl) => {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  return withProtocol
    .replace(/\/socket\.io\/?$/i, '')
    .replace(/\/+$/, '');
};

/**
 * Mendapatkan URL server backend & Socket.IO secara dinamis.
 * Prioritas:
 * 1. `import.meta.env.VITE_BACKEND_URL`
 * 2. Origin browser saat ini (untuk server satu-origin seperti preview/local)
 * 3. Fallback `http://localhost:3000`
 */
export const getSocketUrl = () => {
  const envBackendUrl = normalizeBackendUrl(import.meta.env.VITE_BACKEND_URL);
  if (envBackendUrl) {
    return envBackendUrl;
  }

  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }

  return 'http://localhost:3000';
};

export const SOCKET_URL = getSocketUrl();

/**
 * Membentuk URL endpoint API backend menggunakan base `VITE_BACKEND_URL`.
 */
export const getBackendApiUrl = (apiPath = '') => {
  const base = SOCKET_URL.replace(/\/+$/, '');
  const path = String(apiPath || '').trim();
  if (!path) return base;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
};
