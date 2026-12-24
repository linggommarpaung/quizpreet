// client/src/utils/cache.js
// Helper cache ringan (memori + sessionStorage) agar perpindahan tab terasa instan.

const memoryCache = new Map();

/**
 * Membaca data cache dari memori atau sessionStorage secara aman.
 * @param {string | null} key
 * @param {any} fallback
 * @returns {any}
 */
export const readSessionCache = (key, fallback = null) => {
  if (!key) return fallback;
  if (memoryCache.has(key)) return memoryCache.get(key);

  try {
    const raw = sessionStorage.getItem(key);
    if (raw === null) return fallback;

    const parsed = JSON.parse(raw);
    memoryCache.set(key, parsed);
    return parsed;
  } catch {
    return fallback;
  }
};

/**
 * Menyimpan data cache ke memori dan sessionStorage tanpa melempar error kuota.
 * @param {string | null} key
 * @param {any} value
 */
export const writeSessionCache = (key, value) => {
  if (!key) return;
  memoryCache.set(key, value);

  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Abaikan jika penyimpanan penuh atau diblokir browser
  }
};
