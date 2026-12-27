// client/src/constants/learningLevel.js
// Definisi jalur/tingkat belajar tanpa menampilkan istilah SD/SMP/SMA kepada pengguna.
// Default ketika survei awal dilewati/kosong: 'eksplorasi'.

export const DEFAULT_LEARNING_LEVEL = 'eksplorasi';

export const LEARNING_LEVELS = [
  {
    id: 'fondasi',
    label: 'Fondasi',
    desc: 'Konsep awal & dasar pemahaman',
    adminLabel: 'Fondasi (Dasar / Kelas 4–6)',
  },
  {
    id: 'eksplorasi',
    label: 'Eksplorasi',
    desc: 'Pendalaman logika & penerapan',
    adminLabel: 'Eksplorasi (Menengah Pertama)',
  },
  {
    id: 'masteri',
    label: 'Masteri',
    desc: 'Tingkat lanjut & tantangan ujian',
    adminLabel: 'Masteri (Menengah Atas)',
  },
];

export const ADMIN_LEVEL_OPTIONS = [
  { id: 'semua', label: 'Semua Jalur (Umum)' },
  ...LEARNING_LEVELS.map((lvl) => ({
    id: lvl.id,
    label: lvl.adminLabel,
  })),
];

const VALID_LEVEL_IDS = LEARNING_LEVELS.map((l) => l.id);

export const isValidLearningLevel = (value) =>
  VALID_LEVEL_IDS.includes(String(value || '').trim().toLowerCase());

export const normalizeAdminLevel = (value) => {
  const clean = String(value || '').trim().toLowerCase();
  if (isValidLearningLevel(clean)) return clean;
  return 'semua';
};

export const getLevelMeta = (value) => {
  const clean = String(value || '').trim().toLowerCase();
  return (
    LEARNING_LEVELS.find((l) => l.id === clean) ||
    LEARNING_LEVELS.find((l) => l.id === DEFAULT_LEARNING_LEVEL)
  );
};

export const getAdminLevelLabel = (value) => {
  const clean = normalizeAdminLevel(value);
  const found = ADMIN_LEVEL_OPTIONS.find((opt) => opt.id === clean);
  return found ? found.label : 'Semua Jalur (Umum)';
};

export const mapSurveyRoleToLevel = (survey) => {
  if (!survey || survey.skipped) return null;
  if (isValidLearningLevel(survey.learningLevel)) {
    return String(survey.learningLevel).trim().toLowerCase();
  }
  const combined = `${survey.roleCategory || ''} ${survey.role || ''}`.toLowerCase();
  if (!combined.trim()) return null;

  // Pemetaan eksplisit SD (kelas 4–6) -> Fondasi
  if (
    /\bsd\b/.test(combined) && !/\bsmp\b/.test(combined) ||
    combined.includes('kelas 4') ||
    combined.includes('kelas 5') ||
    combined.includes('kelas 6') ||
    combined.includes('fondasi') ||
    combined.includes('dasar')
  ) {
    return 'fondasi';
  }
  // Pemetaan eksplisit SMP -> Eksplorasi
  if (/\bsmp\b/.test(combined) || /\bmts\b/.test(combined) || combined.includes('eksplorasi')) {
    return 'eksplorasi';
  }
  // Pemetaan eksplisit SMA/SMK/MA -> Masteri
  if (
    /\bsma\b/.test(combined) ||
    /\bsmk\b/.test(combined) ||
    /\bma\b/.test(combined) ||
    combined.includes('masteri')
  ) {
    return 'masteri';
  }

  return null;
};

const getStorageKey = (uid) =>
  uid ? `quizpride_learning_level_${uid}` : 'quizpride_learning_level_guest';

export const saveLocalLearningLevel = (uid, levelId) => {
  if (!isValidLearningLevel(levelId)) return;
  try {
    localStorage.setItem(getStorageKey(uid), String(levelId).trim().toLowerCase());
  } catch {
    // Abaikan jika penyimpanan lokal tidak tersedia
  }
};

export const readLocalLearningLevel = (uid) => {
  try {
    const val = localStorage.getItem(getStorageKey(uid));
    return isValidLearningLevel(val) ? val : null;
  } catch {
    return null;
  }
};

export const resolveUserLearningLevel = (user) => {
  if (isValidLearningLevel(user?.learningLevel)) {
    return String(user.learningLevel).trim().toLowerCase();
  }
  const localVal = readLocalLearningLevel(user?.uid);
  if (localVal) return localVal;

  const fromSurvey = mapSurveyRoleToLevel(user?.survey);
  if (fromSurvey) return fromSurvey;

  return DEFAULT_LEARNING_LEVEL;
};

// Cek apakah dokumen materi/quiz cocok dengan jalur belajar aktif pengguna.
// Dokumen lama tanpa field `tingkat` atau dengan `tingkat === 'semua'` selalu tampil.
export const matchesLearningLevel = (itemTingkat, activeLevel) => {
  if (!activeLevel || !isValidLearningLevel(activeLevel)) return true;
  const cleanItem = String(itemTingkat || '').trim().toLowerCase();
  if (!cleanItem || cleanItem === 'semua' || cleanItem === 'umum') return true;
  return cleanItem === String(activeLevel).trim().toLowerCase();
};
