// client/src/services/appSettingsService.js
// Layanan kontrol sistem & riwayat aktivitas admin yang tersinkronisasi langsung dengan Firestore
// Menggunakan koleksi `adminSetting` (sudah diizinkan di firestore.rules: read true, write isAdmin()).

import { doc, getDoc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { db } from '../config/firebaseConfig';

export const SYSTEM_CONTROLS_DOC = ['adminSetting', 'systemControls'];
export const ACTIVITY_LOG_DOC = ['adminSetting', 'activityLog'];
export const MAX_ACTIVITY_LOG_ITEMS = 25;

export const DEFAULT_SYSTEM_CONTROLS = {
  maintenanceMode: false,
  allowRegistration: true,
  forumDiskusi: true,
};

export const SYSTEM_CONTROL_META = [
  {
    id: 'maintenanceMode',
    title: 'Mode Maintenance',
    description:
      'Kunci seluruh halaman bagi pengguna selama pemeliharaan aplikasi. Admin tetap bisa masuk dengan penanda khusus.',
  },
  {
    id: 'allowRegistration',
    title: 'Pendaftaran Baru',
    description:
      'Izinkan pengguna baru membuat akun QuizPride (email maupun Google). Jika mati, pendaftar baru akan melihat pop-up pemberitahuan.',
  },
  {
    id: 'forumDiskusi',
    title: 'Chat Global',
    description:
      'Aktifkan atau nonaktifkan ruang Chat Global sementara. Chat pribadi antar teman tetap berjalan normal.',
  },
];

export const normalizeSystemControls = (raw = null) => ({
  maintenanceMode: Boolean(raw?.maintenanceMode ?? DEFAULT_SYSTEM_CONTROLS.maintenanceMode),
  allowRegistration:
    typeof raw?.allowRegistration === 'boolean'
      ? raw.allowRegistration
      : DEFAULT_SYSTEM_CONTROLS.allowRegistration,
  forumDiskusi:
    typeof raw?.forumDiskusi === 'boolean'
      ? raw.forumDiskusi
      : DEFAULT_SYSTEM_CONTROLS.forumDiskusi,
  updatedAtMs:
    typeof raw?.updatedAtMs === 'number' && Number.isFinite(raw.updatedAtMs)
      ? raw.updatedAtMs
      : 0,
  updatedByName: typeof raw?.updatedByName === 'string' ? raw.updatedByName : '',
});

export const subscribeSystemControls = (onChange, onError) => {
  const docRef = doc(db, ...SYSTEM_CONTROLS_DOC);
  return onSnapshot(
    docRef,
    (snap) => {
      onChange?.(normalizeSystemControls(snap.exists() ? snap.data() : null));
    },
    (err) => {
      console.error('Gagal menyinkronkan pengaturan sistem:', err);
      onError?.(err);
      onChange?.(DEFAULT_SYSTEM_CONTROLS);
    }
  );
};

export const fetchSystemControlsOnce = async () => {
  try {
    const snap = await getDoc(doc(db, ...SYSTEM_CONTROLS_DOC));
    return normalizeSystemControls(snap.exists() ? snap.data() : null);
  } catch (err) {
    console.warn('Gagal membaca pengaturan sistem saat ini:', err?.message || err);
    return DEFAULT_SYSTEM_CONTROLS;
  }
};

export const appendAdminActivityLog = async ({ title, meta = '', type = 'setting', actorName = 'Admin' }) => {
  const logRef = doc(db, ...ACTIVITY_LOG_DOC);
  const nowMs = Date.now();
  const entry = {
    id: `log-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
    title: String(title || '').trim(),
    meta: String(meta || actorName || 'Admin').trim(),
    type,
    createdAtMs: nowMs,
  };

  let existingItems = [];
  try {
    const snap = await getDoc(logRef);
    if (snap.exists() && Array.isArray(snap.data()?.items)) {
      existingItems = snap.data().items;
    }
  } catch {
    existingItems = [];
  }

  const nextItems = [entry, ...existingItems]
    .filter((item) => item && typeof item.title === 'string' && item.title.trim())
    .slice(0, MAX_ACTIVITY_LOG_ITEMS);

  await setDoc(
    logRef,
    {
      items: nextItems,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  return nextItems;
};

export const subscribeAdminActivityLog = (onChange, onError) => {
  const logRef = doc(db, ...ACTIVITY_LOG_DOC);
  return onSnapshot(
    logRef,
    (snap) => {
      const rawItems = snap.exists() && Array.isArray(snap.data()?.items) ? snap.data().items : [];
      const normalized = rawItems
        .filter((item) => item && typeof item.title === 'string')
        .map((item, idx) => ({
          id: item.id || `log-${idx}`,
          title: item.title,
          meta: item.meta || 'Admin',
          type: item.type || 'setting',
          createdAtMs:
            typeof item.createdAtMs === 'number' && Number.isFinite(item.createdAtMs)
              ? item.createdAtMs
              : 0,
        }))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onChange?.(normalized);
    },
    (err) => {
      console.error('Gagal menyinkronkan riwayat aktivitas admin:', err);
      onError?.(err);
      onChange?.([]);
    }
  );
};

export const updateSystemControl = async ({ key, value, adminUser }) => {
  if (!['maintenanceMode', 'allowRegistration', 'forumDiskusi'].includes(key)) {
    throw new Error('Pengaturan tidak valid.');
  }

  const boolVal = Boolean(value);
  const actorName = adminUser?.name || adminUser?.username || 'Admin';
  const nowMs = Date.now();
  const docRef = doc(db, ...SYSTEM_CONTROLS_DOC);

  await setDoc(
    docRef,
    {
      [key]: boolVal,
      updatedAt: serverTimestamp(),
      updatedAtMs: nowMs,
      updatedByUid: adminUser?.uid || '',
      updatedByName: actorName,
    },
    { merge: true }
  );

  const labelMap = {
    maintenanceMode: 'Mode Maintenance',
    allowRegistration: 'Pendaftaran Baru',
    forumDiskusi: 'Chat Global',
  };
  const statusLabel = boolVal ? 'diaktifkan' : 'dinonaktifkan';

  try {
    await appendAdminActivityLog({
      title: `${labelMap[key]} ${statusLabel}`,
      meta: `Pengaturan oleh ${actorName}`,
      type: 'setting',
      actorName,
    });
  } catch (logErr) {
    console.warn('Pengaturan tersimpan, namun gagal mencatat log aktivitas:', logErr?.message || logErr);
  }
};

export const formatRelativeTimeId = (tsMs, nowMs = Date.now()) => {
  if (!tsMs || !Number.isFinite(tsMs) || tsMs <= 0) return 'Baru saja';
  const diffSec = Math.max(0, Math.floor((nowMs - tsMs) / 1000));
  if (diffSec < 45) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay} hari lalu`;
  return new Date(tsMs).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};
