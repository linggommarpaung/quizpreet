// client/src/utils/notifications.js
// Helper lintas perangkat (Android Chrome, Desktop, PWA) untuk menampilkan
// notifikasi pesan langsung di notification bar browser/OS.

const NOTIF_ENABLED_STORAGE_KEY = 'qp_notif_enabled';
const NOTIF_PREF_EVENT = 'qp-notif-pref-changed';

let swRegistrationPromise = null;

export const isNotificationSupported = () =>
  typeof window !== 'undefined' && 'Notification' in window;

export const getNotificationPermission = () => {
  if (!isNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
};

/**
 * Preferensi notifikasi chat dari menu Pengaturan. Default: false (mati).
 */
export const getChatNotificationsEnabled = () => {
  try {
    return localStorage.getItem(NOTIF_ENABLED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

export const setChatNotificationsEnabled = (enabled) => {
  const next = Boolean(enabled);
  try {
    localStorage.setItem(NOTIF_ENABLED_STORAGE_KEY, next ? 'true' : 'false');
  } catch {
    // Abaikan jika penyimpanan lokal tidak tersedia
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NOTIF_PREF_EVENT, { detail: { enabled: next } }));
  }
  return next;
};

export const NOTIF_PREF_CHANGE_EVENT = NOTIF_PREF_EVENT;

/**
 * Mode senyap otomatis saat berada di menu Materi, Quiz, atau sedang mabar.
 */
export const isQuietNotificationPath = (pathname = '') => {
  const p = String(pathname || '').toLowerCase();
  return (
    p.includes('/forum') ||
    p.includes('/materi') ||
    p.includes('/belajar') ||
    p.includes('/quiz') ||
    p.includes('/contest')
  );
};

export const registerNotificationServiceWorker = () => {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (!window.isSecureContext) {
    return Promise.resolve(null);
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => reg)
      .catch(() => {
        swRegistrationPromise = null;
        return null;
      });
  }
  return swRegistrationPromise;
};

export const requestBrowserNotificationPermission = async () => {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    // Daftarkan Service Worker lebih awal agar siap menerima showNotification()
    registerNotificationServiceWorker();
    const result = await window.Notification.requestPermission();
    return result;
  } catch {
    return window.Notification.permission;
  }
};

const getActiveSwRegistration = async () => {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (existing) {
      if (existing.active) return existing;
      return Promise.race([
        navigator.serviceWorker.ready,
        new Promise((resolve) => window.setTimeout(() => resolve(existing), 1200)),
      ]);
    }
    const registered = await registerNotificationServiceWorker();
    if (!registered) return null;
    if (registered.active) return registered;
    return Promise.race([
      navigator.serviceWorker.ready,
      new Promise((resolve) => window.setTimeout(() => resolve(registered), 1200)),
    ]);
  } catch {
    return null;
  }
};

/**
 * Tampilkan notifikasi di notification bar OS/browser.
 * Mengutamakan ServiceWorkerRegistration.showNotification() agar berjalan di
 * Chrome Android / mobile & PWA, dengan fallback ke `new Notification()` untuk desktop.
 */
export const showSystemNotification = async ({
  title,
  body,
  tag,
  peerUid = '',
  icon = '/quizpride-icon.png',
  url,
}) => {
  if (!isNotificationSupported() || window.Notification.permission !== 'granted') {
    return false;
  }

  const safeTitle = String(title || 'QuizPride').slice(0, 80);
  const safeBody = String(body || 'Pesan baru masuk').slice(0, 180);
  const safeTag = tag || (peerUid ? `qp-chat-${peerUid}` : 'qp-chat-general');
  const targetUrl =
    url || (peerUid ? `/chat?user=${encodeURIComponent(peerUid)}` : '/chat');

  const swOptions = {
    body: safeBody,
    icon: icon || '/quizpride-icon.png',
    badge: '/favicon-32x32.png',
    tag: safeTag,
    renotify: true,
    vibrate: [150, 80, 150],
    silent: false,
    data: {
      peerUid,
      url: targetUrl,
    },
  };

  // 1. Jalur utama: Service Worker showNotification (wajib di Android & paling stabil)
  const registration = await getActiveSwRegistration();
  if (registration && typeof registration.showNotification === 'function') {
    try {
      await registration.showNotification(safeTitle, swOptions);
      return true;
    } catch {
      // Lanjut ke fallback Notification constructor bila SW gagal
    }
  }

  // 2. Fallback desktop: new Notification()
  try {
    const notif = new window.Notification(safeTitle, {
      body: safeBody,
      icon: icon || '/quizpride-icon.png',
      tag: safeTag,
      data: { peerUid, url: targetUrl },
    });
    notif.onclick = () => {
      try {
        window.focus();
        window.dispatchEvent(
          new CustomEvent('qp-open-chat', { detail: { peerUid, url: targetUrl } })
        );
      } catch {
        // Abaikan bila browser memblokir fokus otomatis
      }
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
};
