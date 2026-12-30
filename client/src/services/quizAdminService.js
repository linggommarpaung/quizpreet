// client/src/services/quizAdminService.js
// Service Firestore & Storage khusus manajemen quiz admin dan user dengan struktur:
// quiz/{mapelId} -> { mapel, nama, paketList: [{ id: 'paket 1', nomor: 1, judul, createdAt }], updatedAt }
// quiz/{mapelId}/{paketId}/{quizDocId} -> { createdAt, judul, status, index, soal: [...] }
// quiz/{mapelId}/media/{mediaId} -> metadata media { paketId, nama, storagePath, url, kind, ... }
// Storage path: quiz/{mapelId}/{paketId}/{fileName}

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
} from 'firebase/firestore';
import {
  ref as storageRef,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
} from 'firebase/storage';
import { db, storage } from '../config/firebaseConfig';
import { matchesLearningLevel, normalizeAdminLevel } from '../constants/learningLevel';
import {
  DEFAULT_MAPEL_LIST,
  getMapelLabel,
  normalizeLatihanSoal,
  ALLOWED_IMAGE_TYPES,
  ALLOWED_VIDEO_TYPES,
  MAX_IMAGE_SIZE_BYTES,
  MAX_VIDEO_SIZE_BYTES,
  normalizeMediaName,
  normalizeMediaNameKeepDotless,
  validateMediaFile,
  formatFileSize,
} from './materiAdminService';

export {
  DEFAULT_MAPEL_LIST,
  getMapelLabel,
  normalizeLatihanSoal,
  ALLOWED_IMAGE_TYPES,
  ALLOWED_VIDEO_TYPES,
  MAX_IMAGE_SIZE_BYTES,
  MAX_VIDEO_SIZE_BYTES,
  normalizeMediaName,
  normalizeMediaNameKeepDotless,
  validateMediaFile,
  formatFileSize,
};

const getSafeExtension = (file) => {
  const nameExt = String(file?.name || '')
    .split('.')
    .pop()
    ?.toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (nameExt && nameExt.length <= 5) return nameExt;
  const map = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/ogg': 'ogg',
    'video/quicktime': 'mov',
  };
  return map[file?.type] || 'bin';
};

export const formatPaketLabel = (paket) => {
  const nomor = Number(paket?.nomor) || Number(String(paket?.id || '').replace(/[^\d]/g, '')) || 1;
  return `Paket ${nomor}`;
};

export const formatPaketShortCode = (paket) => {
  const nomor = Number(paket?.nomor) || Number(String(paket?.id || '').replace(/[^\d]/g, '')) || 1;
  return `Q${nomor}`;
};

const LEVEL_SORT_ORDER = {
  semua: 0,
  fondasi: 1,
  eksplorasi: 2,
  masteri: 3,
};

export const sortPaketItems = (items) =>
  [...items].sort((a, b) => {
    if (a.mapelId !== b.mapelId) return String(a.mapelId || '').localeCompare(String(b.mapelId || ''));
    const lvlA = LEVEL_SORT_ORDER[normalizeAdminLevel(a.tingkat)] ?? 99;
    const lvlB = LEVEL_SORT_ORDER[normalizeAdminLevel(b.tingkat)] ?? 99;
    if (lvlA !== lvlB) return lvlA - lvlB;
    return (Number(a.nomor) || 0) - (Number(b.nomor) || 0);
  });

// Ambil semua dokumen mapel beserta paketList dari koleksi `quiz`
export const fetchAllMapelPaket = async () => {
  const snap = await getDocs(collection(db, 'quiz'));
  const results = [];

  snap.forEach((docSnap) => {
    const data = docSnap.data() || {};
    const mapelId = docSnap.id;
    const mapelNama = data.nama || getMapelLabel(mapelId);
    const paketList = Array.isArray(data.paketList) ? data.paketList : [];

    paketList.forEach((paket) => {
      if (!paket || !paket.id) return;
      results.push({
        mapelId,
        mapelNama,
        id: paket.id,
        nomor: Number(paket.nomor) || Number(String(paket.id).replace(/[^\d]/g, '')) || 1,
        judul: paket.judul || formatPaketLabel(paket),
        tingkat: normalizeAdminLevel(paket.tingkat),
        createdAt: paket.createdAt || null,
      });
    });
  });

  return sortPaketItems(results);
};

// Ambil info 1 paket spesifik dari dokumen `quiz/{mapelId}`
export const fetchPaketInfo = async (mapelId, paketId) => {
  const mapelRef = doc(db, 'quiz', mapelId);
  const mapelSnap = await getDoc(mapelRef);
  const fallbackNomor = Number(String(paketId).replace(/[^\d]/g, '')) || 1;

  if (!mapelSnap.exists()) {
    return {
      mapelId,
      mapelNama: getMapelLabel(mapelId),
      id: paketId,
      nomor: fallbackNomor,
      judul: `Paket ${fallbackNomor}`,
      tingkat: 'semua',
    };
  }

  const data = mapelSnap.data() || {};
  const paketList = Array.isArray(data.paketList) ? data.paketList : [];
  const found = paketList.find((p) => p.id === paketId);
  const nomor = Number(found?.nomor) || fallbackNomor;

  return {
    mapelId,
    mapelNama: data.nama || getMapelLabel(mapelId),
    id: paketId,
    nomor,
    judul: found?.judul || `Paket ${nomor}`,
    tingkat: normalizeAdminLevel(found?.tingkat),
  };
};

// Buat paket quiz baru di dokumen `quiz/{mapelId}` -> paketList
export const createPaket = async ({ mapelId, judul, nomor, tingkat = 'semua' }) => {
  const cleanMapelId = mapelId.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const cleanJudul = judul.trim();
  if (!cleanMapelId) throw new Error('Kode mapel tidak valid.');
  if (!cleanJudul) throw new Error('Judul paket quiz tidak boleh kosong.');

  const mapelRef = doc(db, 'quiz', cleanMapelId);
  const mapelSnap = await getDoc(mapelRef);
  const existingData = mapelSnap.exists() ? mapelSnap.data() || {} : {};
  const existingList = Array.isArray(existingData.paketList) ? existingData.paketList : [];

  const safeTingkat = normalizeAdminLevel(tingkat);
  const sameCategoryList = existingList.filter(
    (p) => normalizeAdminLevel(p?.tingkat) === safeTingkat
  );

  const parsedNomor = Number(nomor);
  const nextNomor =
    Number.isInteger(parsedNomor) && parsedNomor > 0
      ? parsedNomor
      : sameCategoryList.reduce((max, p) => Math.max(max, Number(p.nomor) || 0), 0) + 1;

  // Gunakan paketId terpisah per kategori agar paket antar kategori tidak saling bertabrakan
  const paketId = `${safeTingkat} paket ${nextNomor}`;
  if (
    existingList.some((p) => p?.id === paketId) ||
    sameCategoryList.some((p) => (Number(p?.nomor) || 0) === nextNomor)
  ) {
    throw new Error(
      `Paket ${nextNomor} untuk kategori "${safeTingkat}" sudah ada pada mapel ${cleanMapelId}.`
    );
  }

  const newPaket = {
    id: paketId,
    nomor: nextNomor,
    judul: cleanJudul,
    tingkat: safeTingkat,
    createdAt: new Date().toISOString(),
  };

  const nextList = [...existingList, newPaket].sort((a, b) => {
    const lvlA = LEVEL_SORT_ORDER[normalizeAdminLevel(a?.tingkat)] ?? 99;
    const lvlB = LEVEL_SORT_ORDER[normalizeAdminLevel(b?.tingkat)] ?? 99;
    if (lvlA !== lvlB) return lvlA - lvlB;
    return (Number(a?.nomor) || 0) - (Number(b?.nomor) || 0);
  });

  await setDoc(
    mapelRef,
    {
      mapel: cleanMapelId,
      nama: existingData.nama || getMapelLabel(cleanMapelId),
      paketList: nextList,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  return {
    mapelId: cleanMapelId,
    mapelNama: existingData.nama || getMapelLabel(cleanMapelId),
    ...newPaket,
  };
};

// Perbarui metadata paket quiz (judul / kategori tingkat jalur belajar) di `quiz/{mapelId}.paketList`
export const updatePaket = async (mapelId, paketId, { judul, tingkat }) => {
  const mapelRef = doc(db, 'quiz', mapelId);
  const mapelSnap = await getDoc(mapelRef);
  if (!mapelSnap.exists()) {
    throw new Error(`Dokumen mapel quiz ${mapelId} tidak ditemukan.`);
  }
  const data = mapelSnap.data() || {};
  const existingList = Array.isArray(data.paketList) ? data.paketList : [];
  let updatedItem = null;

  const nextList = existingList.map((paket) => {
    if (paket?.id !== paketId) return paket;
    const nextJudul =
      judul !== undefined && String(judul).trim() ? String(judul).trim() : paket.judul;
    const nextTingkat =
      tingkat !== undefined ? normalizeAdminLevel(tingkat) : normalizeAdminLevel(paket.tingkat);
    updatedItem = {
      ...paket,
      judul: nextJudul,
      tingkat: nextTingkat,
    };
    return updatedItem;
  });

  if (!updatedItem) {
    throw new Error(`Paket "${paketId}" tidak ditemukan pada mapel ${mapelId}.`);
  }

  await updateDoc(mapelRef, {
    paketList: nextList,
    updatedAt: serverTimestamp(),
  });

  return {
    mapelId,
    mapelNama: data.nama || getMapelLabel(mapelId),
    ...updatedItem,
  };
};

// Hapus paket beserta seluruh dokumen quiz & media di subkoleksi `quiz/{mapelId}/{paketId}`
export const deletePaket = async (mapelId, paketId) => {
  const quizColRef = collection(db, 'quiz', mapelId, paketId);
  const snap = await getDocs(quizColRef);
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));

  try {
    const mediaItems = await fetchMediaInPaket(mapelId, paketId);
    await Promise.all(mediaItems.map((item) => deleteMediaInPaket(mapelId, item)));
  } catch (err) {
    console.warn('Pembersihan media paket quiz dilewati:', err);
  }

  const mapelRef = doc(db, 'quiz', mapelId);
  const mapelSnap = await getDoc(mapelRef);
  if (mapelSnap.exists()) {
    const data = mapelSnap.data() || {};
    const existingList = Array.isArray(data.paketList) ? data.paketList : [];
    const nextList = existingList.filter((p) => p.id !== paketId);
    await updateDoc(mapelRef, {
      paketList: nextList,
      updatedAt: serverTimestamp(),
    });
  }
};

// Helper cek apakah status kuis dianggap aktif/tayang untuk user
export const isQuizActive = (item) =>
  String(item?.status ?? 'Aktif').trim().toLowerCase() !== 'draft';

const sortByIndexAsc = (items) =>
  [...items].sort((a, b) => {
    const idxA = Number.isFinite(Number(a.index)) ? Number(a.index) : 999999;
    const idxB = Number.isFinite(Number(b.index)) ? Number(b.index) : 999999;
    if (idxA !== idxB) return idxA - idxB;
    return String(a.judul || '').localeCompare(String(b.judul || ''));
  });

// Ambil seluruh kuis dalam satu paket: quiz/{mapelId}/{paketId} diurutkan berdasarkan index
export const fetchQuizSetsInPaket = async (mapelId, paketId) => {
  const colRef = collection(db, 'quiz', mapelId, paketId);
  try {
    const q = query(colRef, orderBy('index', 'asc'));
    const snap = await getDocs(q);
    if (snap.empty) {
      const fallbackSnap = await getDocs(colRef);
      return sortByIndexAsc(
        fallbackSnap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
      );
    }
    return sortByIndexAsc(snap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })));
  } catch {
    const fallbackSnap = await getDocs(colRef);
    return sortByIndexAsc(
      fallbackSnap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
    );
  }
};

// Ambil seluruh kuis aktif (tayang) untuk sisi user dalam satu paket (pengelompokan kategori mengikuti paket)
export const fetchActiveQuizSetsInPaket = async (mapelId, paketId) => {
  const allItems = await fetchQuizSetsInPaket(mapelId, paketId);
  return allItems.filter((item) => isQuizActive(item));
};

// Ambil 1 dokumen kuis untuk edit / main
export const fetchSingleQuizSet = async (mapelId, paketId, quizDocId) => {
  const ref = doc(db, 'quiz', mapelId, paketId, quizDocId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
};

// Tambah kuis baru ke `quiz/{mapelId}/{paketId}/{docIdOtomatis}` (tanpa konten, langsung soal)
export const createQuizSet = async (mapelId, paketId, { judul, status, index, tingkat, soal }) => {
  const colRef = collection(db, 'quiz', mapelId, paketId);
  const normalizedSoal = normalizeLatihanSoal(soal);
  const payload = {
    createdAt: serverTimestamp(),
    judul: judul.trim(),
    status: status || 'Aktif',
    index: Math.max(0, Math.floor(Number(index) || 0)),
    soal: normalizedSoal,
    questionCount: normalizedSoal.length,
  };
  if (tingkat !== undefined) {
    payload.tingkat = normalizeAdminLevel(tingkat);
  }
  const createdRef = await addDoc(colRef, payload);
  return { id: createdRef.id, ...payload };
};

// Perbarui dokumen kuis yang sudah ada
export const updateQuizSet = async (
  mapelId,
  paketId,
  quizDocId,
  { judul, status, index, tingkat, soal }
) => {
  const ref = doc(db, 'quiz', mapelId, paketId, quizDocId);
  const payload = {
    judul: judul.trim(),
    status: status || 'Aktif',
    index: Math.max(0, Math.floor(Number(index) || 0)),
    updatedAt: serverTimestamp(),
  };
  if (tingkat !== undefined) {
    payload.tingkat = normalizeAdminLevel(tingkat);
  }
  if (soal !== undefined) {
    const normalizedSoal = normalizeLatihanSoal(soal);
    payload.soal = normalizedSoal;
    payload.questionCount = normalizedSoal.length;
  }
  await updateDoc(ref, payload);
  return { id: quizDocId, ...payload };
};

// Hapus 1 dokumen kuis
export const deleteQuizSet = async (mapelId, paketId, quizDocId) => {
  const ref = doc(db, 'quiz', mapelId, paketId, quizDocId);
  await deleteDoc(ref);
};

// Ringkasan statistik quiz untuk daftar mapel user & admin
export const fetchQuizSummaryStats = async (level = null) => {
  const snap = await getDocs(collection(db, 'quiz'));
  const mapelDocs = snap.docs.map((docSnap) => ({
    id: docSnap.id,
    data: docSnap.data() || {},
  }));

  const perMapel = await Promise.all(
    mapelDocs.map(async ({ id: mapelId, data }) => {
      const mapelNama = data.nama || getMapelLabel(mapelId);
      const paketList = Array.isArray(data.paketList)
        ? data.paketList.filter(
            (p) => p && p.id && (!level || matchesLearningLevel(p.tingkat, level))
          )
        : [];

      const paketCounts = await Promise.all(
        paketList.map(async (paket) => {
          try {
            const qSnap = await getDocs(collection(db, 'quiz', mapelId, paket.id));
            let aktif = 0;
            let draft = 0;
            let totalSoal = 0;
            qSnap.forEach((qDoc) => {
              const qData = qDoc.data() || {};
              if (isQuizActive(qData)) {
                aktif += 1;
                totalSoal += Array.isArray(qData.soal)
                  ? qData.soal.length
                  : Number(qData.questionCount) || 0;
              } else {
                draft += 1;
              }
            });
            return { total: qSnap.size, aktif, draft, totalSoal };
          } catch {
            return { total: 0, aktif: 0, draft: 0, totalSoal: 0 };
          }
        })
      );

      const quizCount = paketCounts.reduce((acc, c) => acc + c.total, 0);
      const aktifCount = paketCounts.reduce((acc, c) => acc + c.aktif, 0);
      const draftCount = paketCounts.reduce((acc, c) => acc + c.draft, 0);
      const totalSoal = paketCounts.reduce((acc, c) => acc + c.totalSoal, 0);

      return {
        mapelId,
        mapelNama,
        paketCount: paketList.length,
        quizCount,
        aktifCount,
        draftCount,
        totalSoal,
      };
    })
  );

  return {
    totalMapel: perMapel.length,
    totalPaket: perMapel.reduce((acc, m) => acc + m.paketCount, 0),
    totalQuiz: perMapel.reduce((acc, m) => acc + m.quizCount, 0),
    totalAktif: perMapel.reduce((acc, m) => acc + m.aktifCount, 0),
    totalDraft: perMapel.reduce((acc, m) => acc + m.draftCount, 0),
    perMapel,
  };
};

// Ambil daftar mapel lengkap untuk halaman Quiz user beserta jumlah paket & kuis aktif
export const fetchQuizMapelWithCountsForUser = async (level = null) => {
  const summary = await fetchQuizSummaryStats(level);
  const byId = new Map(summary.perMapel.map((m) => [m.mapelId, m]));

  const merged = DEFAULT_MAPEL_LIST.map((def, orderIdx) => {
    const found = byId.get(def.id);
    return {
      mapelId: def.id,
      mapelNama: found?.mapelNama || def.nama,
      paketCount: found?.paketCount || 0,
      quizCount: found?.aktifCount || 0,
      totalSoal: found?.totalSoal || 0,
      orderIdx,
    };
  });

  summary.perMapel.forEach((item, extraIdx) => {
    if (!DEFAULT_MAPEL_LIST.some((d) => d.id === item.mapelId)) {
      merged.push({
        mapelId: item.mapelId,
        mapelNama: item.mapelNama,
        paketCount: item.paketCount,
        quizCount: item.aktifCount,
        totalSoal: item.totalSoal,
        orderIdx: DEFAULT_MAPEL_LIST.length + extraIdx,
      });
    }
  });

  return merged.sort((a, b) => {
    if ((b.quizCount > 0) !== (a.quizCount > 0)) {
      return b.quizCount > 0 ? 1 : -1;
    }
    if ((b.paketCount > 0) !== (a.paketCount > 0)) {
      return b.paketCount > 0 ? 1 : -1;
    }
    return a.orderIdx - b.orderIdx;
  });
};

// Ambil daftar paket untuk 1 mapel beserta jumlah kuis aktif & total soal
export const fetchPaketListWithQuizCount = async (mapelId, level = null) => {
  const mapelRef = doc(db, 'quiz', mapelId);
  const mapelSnap = await getDoc(mapelRef);
  if (!mapelSnap.exists()) return [];

  const data = mapelSnap.data() || {};
  const paketList = Array.isArray(data.paketList)
    ? data.paketList.filter(
        (p) => p && p.id && (!level || matchesLearningLevel(p.tingkat, level))
      )
    : [];

  const enriched = await Promise.all(
    paketList.map(async (paket) => {
      const nomor = Number(paket.nomor) || Number(String(paket.id).replace(/[^\d]/g, '')) || 1;
      try {
        const items = await fetchActiveQuizSetsInPaket(mapelId, paket.id);
        const totalSoal = items.reduce(
          (acc, q) => acc + (Array.isArray(q.soal) ? q.soal.length : Number(q.questionCount) || 0),
          0
        );
        return {
          mapelId,
          mapelNama: data.nama || getMapelLabel(mapelId),
          id: paket.id,
          nomor,
          judul: paket.judul || `Paket ${nomor}`,
          tingkat: normalizeAdminLevel(paket.tingkat),
          quizCount: items.length,
          totalSoal,
        };
      } catch {
        return {
          mapelId,
          mapelNama: data.nama || getMapelLabel(mapelId),
          id: paket.id,
          nomor,
          judul: paket.judul || `Paket ${nomor}`,
          tingkat: normalizeAdminLevel(paket.tingkat),
          quizCount: 0,
          totalSoal: 0,
        };
      }
    })
  );

  return sortPaketItems(enriched);
};

// Pesan error ramah untuk izin Firestore
export const formatQuizFirestoreError = (
  error,
  fallback = 'Terjadi kesalahan pada Firestore.'
) => {
  if (error?.code === 'permission-denied') {
    return 'Izin Firestore ditolak. Pastikan rules untuk koleksi "quiz" sudah di-publish di Firebase Console.';
  }
  return error?.message || fallback;
};

export const formatQuizStorageError = (
  error,
  fallback = 'Terjadi kesalahan pada Firebase Storage.'
) => {
  if (error?.code === 'storage/unauthorized') {
    return 'Izin Storage ditolak. Pastikan Firebase Storage rules untuk folder "quiz" sudah di-publish di Firebase Console.';
  }
  if (error?.code === 'storage/canceled') {
    return 'Upload dibatalkan.';
  }
  if (error?.code === 'storage/quota-exceeded') {
    return 'Kuota Firebase Storage sudah penuh.';
  }
  return error?.message || fallback;
};

// ==================== MANAJEMEN MEDIA PAKET QUIZ (STORAGE + FIRESTORE) ====================

// Ambil semua media milik 1 paket quiz dari Firestore: quiz/{mapelId}/media (filter paketId)
export const fetchMediaInPaket = async (mapelId, paketId) => {
  const mediaCol = collection(db, 'quiz', mapelId, 'media');
  const q = query(mediaCol, where('paketId', '==', paketId));
  const snap = await getDocs(q);
  const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return items.sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || '')));
};

// Upload media ke Storage: quiz/{mapelId}/{paketId}/{fileName} & simpan metadata di Firestore
export const uploadMediaInPaket = async (mapelId, paketId, file, rawName, onProgress) => {
  const { kind, contentType } = validateMediaFile(file);
  const cleanName = normalizeMediaNameKeepDotless(rawName);
  if (!cleanName) {
    throw new Error('Nama media wajib diisi (huruf, angka, garis bawah, atau tanda hubung).');
  }

  const existing = await fetchMediaInPaket(mapelId, paketId);
  if (existing.some((item) => String(item.nama || '').toLowerCase() === cleanName)) {
    throw new Error(`Nama media "{${cleanName}}" sudah digunakan di paket ini. Gunakan nama lain.`);
  }

  const ext = getSafeExtension(file);
  const uniqueSuffix = Date.now().toString(36);
  const storageFileName = `${cleanName}_${uniqueSuffix}.${ext}`;
  const path = `quiz/${mapelId}/${paketId}/${storageFileName}`;
  const fileRef = storageRef(storage, path);

  const downloadUrl = await new Promise((resolve, reject) => {
    const uploadTask = uploadBytesResumable(fileRef, file, {
      contentType,
    });

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        if (typeof onProgress === 'function' && snapshot.totalBytes > 0) {
          const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          onProgress(pct);
        }
      },
      (error) => reject(error),
      async () => {
        try {
          const url = await getDownloadURL(uploadTask.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });

  const mediaCol = collection(db, 'quiz', mapelId, 'media');
  const payload = {
    paketId,
    nama: cleanName,
    storageFileName,
    originalFileName: file.name || storageFileName,
    storagePath: path,
    url: downloadUrl,
    contentType,
    kind,
    size: Number(file.size) || 0,
    createdAt: serverTimestamp(),
  };

  try {
    const docRef = await addDoc(mediaCol, payload);
    return { id: docRef.id, ...payload };
  } catch (err) {
    await deleteObject(fileRef).catch(() => {});
    throw err;
  }
};

// Ubah nama shortcode media di Firestore ({nama_lama} -> {nama_baru})
export const renameMediaInPaket = async (mapelId, paketId, mediaId, newRawName) => {
  const cleanName = normalizeMediaNameKeepDotless(newRawName);
  if (!cleanName) {
    throw new Error('Nama media tidak boleh kosong.');
  }

  const existing = await fetchMediaInPaket(mapelId, paketId);
  const duplicate = existing.find(
    (item) => item.id !== mediaId && String(item.nama || '').toLowerCase() === cleanName
  );
  if (duplicate) {
    throw new Error(`Nama media "{${cleanName}}" sudah dipakai di paket ini.`);
  }

  const docRef = doc(db, 'quiz', mapelId, 'media', mediaId);
  await updateDoc(docRef, {
    nama: cleanName,
    updatedAt: serverTimestamp(),
  });
  return cleanName;
};

// Hapus media dari Firebase Storage dan Firestore
export const deleteMediaInPaket = async (mapelId, mediaItem) => {
  if (!mediaItem?.id) return;
  if (mediaItem.storagePath) {
    try {
      await deleteObject(storageRef(storage, mediaItem.storagePath));
    } catch (error) {
      if (error?.code !== 'storage/object-not-found') {
        throw error;
      }
    }
  }
  await deleteDoc(doc(db, 'quiz', mapelId, 'media', mediaItem.id));
};
