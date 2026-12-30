// client/src/services/materiAdminService.js
// Service Firestore khusus manajemen materi admin dengan struktur:
// materi/{mapelId}/{babId}/{uid} -> { createdAt, judul, konten, status, index }
// Metadata daftar bab disimpan pada dokumen materi/{mapelId}.babList agar bab kosong tetap tampil.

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

export const DEFAULT_MAPEL_LIST = [
  { id: 'MTK', nama: 'Matematika' },
  { id: 'IPA', nama: 'IPA (Sains)' },
  { id: 'IPS', nama: 'IPS (Sosial)' },
  { id: 'EN', nama: 'Bahasa Inggris' },
  { id: 'ID', nama: 'Bahasa Indonesia' },
];

export const getMapelLabel = (mapelId) => {
  const found = DEFAULT_MAPEL_LIST.find((m) => m.id === mapelId);
  return found ? found.nama : mapelId;
};

const LEVEL_SORT_ORDER = {
  semua: 0,
  fondasi: 1,
  eksplorasi: 2,
  masteri: 3,
};

export const sortBabItems = (items) =>
  [...items].sort((a, b) => {
    if (a.mapelId !== b.mapelId) return String(a.mapelId || '').localeCompare(String(b.mapelId || ''));
    const lvlA = LEVEL_SORT_ORDER[normalizeAdminLevel(a.tingkat)] ?? 99;
    const lvlB = LEVEL_SORT_ORDER[normalizeAdminLevel(b.tingkat)] ?? 99;
    if (lvlA !== lvlB) return lvlA - lvlB;
    return (Number(a.nomor) || 0) - (Number(b.nomor) || 0);
  });

// Ambil semua dokumen mapel beserta babList dari koleksi `materi`
export const fetchAllMapelBab = async () => {
  const snap = await getDocs(collection(db, 'materi'));
  const results = [];

  snap.forEach((docSnap) => {
    const data = docSnap.data() || {};
    const mapelId = docSnap.id;
    const mapelNama = data.nama || getMapelLabel(mapelId);
    const babList = Array.isArray(data.babList) ? data.babList : [];

    babList.forEach((bab) => {
      if (!bab || !bab.id) return;
      results.push({
        mapelId,
        mapelNama,
        id: bab.id,
        nomor: Number(bab.nomor) || Number(String(bab.id).replace(/[^\d]/g, '')) || 1,
        judul: bab.judul || bab.id,
        tingkat: normalizeAdminLevel(bab.tingkat),
        createdAt: bab.createdAt || null,
      });
    });
  });

  // Urutkan berdasarkan mapel, kategori tingkat, lalu nomor bab
  return sortBabItems(results);
};

// Ambil info 1 bab spesifik dari dokumen `materi/{mapelId}`
export const fetchBabInfo = async (mapelId, babId) => {
  const mapelRef = doc(db, 'materi', mapelId);
  const mapelSnap = await getDoc(mapelRef);
  if (!mapelSnap.exists()) {
    return {
      mapelId,
      mapelNama: getMapelLabel(mapelId),
      id: babId,
      nomor: Number(String(babId).replace(/[^\d]/g, '')) || 1,
      judul: babId,
      tingkat: 'semua',
    };
  }
  const data = mapelSnap.data() || {};
  const babList = Array.isArray(data.babList) ? data.babList : [];
  const found = babList.find((b) => b.id === babId);
  return {
    mapelId,
    mapelNama: data.nama || getMapelLabel(mapelId),
    id: babId,
    nomor: Number(found?.nomor) || Number(String(babId).replace(/[^\d]/g, '')) || 1,
    judul: found?.judul || babId,
    tingkat: normalizeAdminLevel(found?.tingkat),
  };
};

// Buat bab baru di dokumen `materi/{mapelId}` -> babList
export const createBab = async ({ mapelId, judul, nomor, tingkat = 'semua' }) => {
  const cleanMapelId = mapelId.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const cleanJudul = judul.trim();
  if (!cleanMapelId) throw new Error('Kode mapel tidak valid.');
  if (!cleanJudul) throw new Error('Judul bab tidak boleh kosong.');

  const mapelRef = doc(db, 'materi', cleanMapelId);
  const mapelSnap = await getDoc(mapelRef);
  const existingData = mapelSnap.exists() ? mapelSnap.data() || {} : {};
  const existingList = Array.isArray(existingData.babList) ? existingData.babList : [];

  const safeTingkat = normalizeAdminLevel(tingkat);
  const sameCategoryList = existingList.filter(
    (b) => normalizeAdminLevel(b?.tingkat) === safeTingkat
  );

  const parsedNomor = Number(nomor);
  const nextNomor =
    Number.isInteger(parsedNomor) && parsedNomor > 0
      ? parsedNomor
      : sameCategoryList.reduce((max, b) => Math.max(max, Number(b.nomor) || 0), 0) + 1;

  // Gunakan babId terpisah per kategori agar bab antar kategori tidak saling bertabrakan
  const babId = `${safeTingkat} bab ${nextNomor}`;
  if (
    existingList.some((b) => b?.id === babId) ||
    sameCategoryList.some((b) => (Number(b?.nomor) || 0) === nextNomor)
  ) {
    throw new Error(`Bab ${nextNomor} untuk kategori "${safeTingkat}" sudah ada pada mapel ${cleanMapelId}.`);
  }

  const newBab = {
    id: babId,
    nomor: nextNomor,
    judul: cleanJudul,
    tingkat: safeTingkat,
    createdAt: new Date().toISOString(),
  };

  const nextList = [...existingList, newBab].sort((a, b) => {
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
      babList: nextList,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  return {
    mapelId: cleanMapelId,
    mapelNama: existingData.nama || getMapelLabel(cleanMapelId),
    ...newBab,
  };
};

// Perbarui metadata bab (judul / kategori tingkat jalur belajar) di `materi/{mapelId}.babList`
export const updateBab = async (mapelId, babId, { judul, tingkat }) => {
  const mapelRef = doc(db, 'materi', mapelId);
  const mapelSnap = await getDoc(mapelRef);
  if (!mapelSnap.exists()) {
    throw new Error(`Dokumen mapel ${mapelId} tidak ditemukan.`);
  }
  const data = mapelSnap.data() || {};
  const existingList = Array.isArray(data.babList) ? data.babList : [];
  let updatedItem = null;

  const nextList = existingList.map((bab) => {
    if (bab?.id !== babId) return bab;
    const nextJudul = judul !== undefined && String(judul).trim() ? String(judul).trim() : bab.judul;
    const nextTingkat =
      tingkat !== undefined ? normalizeAdminLevel(tingkat) : normalizeAdminLevel(bab.tingkat);
    updatedItem = {
      ...bab,
      judul: nextJudul,
      tingkat: nextTingkat,
    };
    return updatedItem;
  });

  if (!updatedItem) {
    throw new Error(`Bab "${babId}" tidak ditemukan pada mapel ${mapelId}.`);
  }

  await updateDoc(mapelRef, {
    babList: nextList,
    updatedAt: serverTimestamp(),
  });

  return {
    mapelId,
    mapelNama: data.nama || getMapelLabel(mapelId),
    ...updatedItem,
  };
};

// Hapus bab beserta seluruh dokumen materi & media di subkoleksi `materi/{mapelId}/{babId}`
export const deleteBab = async (mapelId, babId) => {
  const materiColRef = collection(db, 'materi', mapelId, babId);
  const snap = await getDocs(materiColRef);
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));

  // Bersihkan juga seluruh file media milik bab ini dari Storage & Firestore
  try {
    const mediaItems = await fetchMediaInBab(mapelId, babId);
    await Promise.all(mediaItems.map((item) => deleteMediaInBab(mapelId, item)));
  } catch (err) {
    console.warn('Pembersihan media bab dilewati:', err);
  }

  const mapelRef = doc(db, 'materi', mapelId);
  const mapelSnap = await getDoc(mapelRef);
  if (mapelSnap.exists()) {
    const data = mapelSnap.data() || {};
    const existingList = Array.isArray(data.babList) ? data.babList : [];
    const nextList = existingList.filter((b) => b.id !== babId);
    await updateDoc(mapelRef, {
      babList: nextList,
      updatedAt: serverTimestamp(),
    });
  }
};

// Helper cek apakah status materi dianggap aktif/tayang untuk user
export const isMateriActive = (item) =>
  String(item?.status ?? 'Aktif').trim().toLowerCase() !== 'draft';

const sortByIndexAsc = (items) =>
  [...items].sort((a, b) => {
    const idxA = Number.isFinite(Number(a.index)) ? Number(a.index) : 999999;
    const idxB = Number.isFinite(Number(b.index)) ? Number(b.index) : 999999;
    if (idxA !== idxB) return idxA - idxB;
    return String(a.judul || '').localeCompare(String(b.judul || ''));
  });

// Ambil seluruh materi dalam satu bab: materi/{mapelId}/{babId} diurutkan berdasarkan index
export const fetchMateriInBab = async (mapelId, babId) => {
  const colRef = collection(db, 'materi', mapelId, babId);
  try {
    const q = query(colRef, orderBy('index', 'asc'));
    const snap = await getDocs(q);
    if (snap.empty) {
      // Fallback tanpa orderBy bila ada dokumen yang belum memiliki field index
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

// Ambil seluruh materi aktif (tayang) untuk sisi user dalam satu bab (pengelompokan kategori mengikuti bab)
export const fetchActiveMateriInBab = async (mapelId, babId) => {
  const allItems = await fetchMateriInBab(mapelId, babId);
  return allItems.filter((item) => isMateriActive(item));
};

// Ringkasan statistik materi real-time untuk kartu & grafik Admin Dashboard
export const fetchMateriSummaryStats = async (level = null) => {
  const snap = await getDocs(collection(db, 'materi'));
  const mapelDocs = snap.docs.map((docSnap) => ({
    id: docSnap.id,
    data: docSnap.data() || {},
  }));

  const perMapel = await Promise.all(
    mapelDocs.map(async ({ id: mapelId, data }) => {
      const mapelNama = data.nama || getMapelLabel(mapelId);
      const babList = Array.isArray(data.babList)
        ? data.babList.filter(
            (b) => b && b.id && (!level || matchesLearningLevel(b.tingkat, level))
          )
        : [];

      const babCounts = await Promise.all(
        babList.map(async (bab) => {
          try {
            const mSnap = await getDocs(collection(db, 'materi', mapelId, bab.id));
            let aktif = 0;
            let draft = 0;
            mSnap.forEach((mDoc) => {
              const mData = mDoc.data();
              if (isMateriActive(mData)) {
                aktif += 1;
              } else {
                draft += 1;
              }
            });
            return { total: mSnap.size, aktif, draft };
          } catch {
            return { total: 0, aktif: 0, draft: 0 };
          }
        })
      );

      const materiCount = babCounts.reduce((acc, c) => acc + c.total, 0);
      const aktifCount = babCounts.reduce((acc, c) => acc + c.aktif, 0);
      const draftCount = babCounts.reduce((acc, c) => acc + c.draft, 0);

      return {
        mapelId,
        mapelNama,
        babCount: babList.length,
        materiCount,
        aktifCount,
        draftCount,
      };
    })
  );

  const totalBab = perMapel.reduce((acc, m) => acc + m.babCount, 0);
  const totalMateri = perMapel.reduce((acc, m) => acc + m.materiCount, 0);
  const totalAktif = perMapel.reduce((acc, m) => acc + m.aktifCount, 0);
  const totalDraft = perMapel.reduce((acc, m) => acc + m.draftCount, 0);

  return {
    totalMapel: perMapel.length,
    totalBab,
    totalMateri,
    totalAktif,
    totalDraft,
    perMapel,
  };
};

// Ambil daftar mapel lengkap untuk tampilan user beserta jumlah bab & materi aktif
export const fetchMapelWithCountsForUser = async (level = null) => {
  const summary = await fetchMateriSummaryStats(level);
  const byId = new Map(summary.perMapel.map((m) => [m.mapelId, m]));

  const merged = DEFAULT_MAPEL_LIST.map((def, orderIdx) => {
    const found = byId.get(def.id);
    return {
      mapelId: def.id,
      mapelNama: found?.mapelNama || def.nama,
      babCount: found?.babCount || 0,
      materiCount: found?.aktifCount || 0,
      orderIdx,
    };
  });

  // Sertakan mapel kustom di luar DEFAULT_MAPEL_LIST yang dibuat admin
  summary.perMapel.forEach((item, extraIdx) => {
    if (!DEFAULT_MAPEL_LIST.some((d) => d.id === item.mapelId)) {
      merged.push({
        mapelId: item.mapelId,
        mapelNama: item.mapelNama,
        babCount: item.babCount,
        materiCount: item.aktifCount,
        orderIdx: DEFAULT_MAPEL_LIST.length + extraIdx,
      });
    }
  });

  return merged.sort((a, b) => {
    if ((b.materiCount > 0) !== (a.materiCount > 0)) {
      return b.materiCount > 0 ? 1 : -1;
    }
    if ((b.babCount > 0) !== (a.babCount > 0)) {
      return b.babCount > 0 ? 1 : -1;
    }
    return a.orderIdx - b.orderIdx;
  });
};

// Ambil daftar bab untuk 1 mapel beserta jumlah materi aktif di dalam tiap bab
export const fetchBabListWithMateriCount = async (mapelId, level = null) => {
  const mapelRef = doc(db, 'materi', mapelId);
  const mapelSnap = await getDoc(mapelRef);
  if (!mapelSnap.exists()) return [];

  const data = mapelSnap.data() || {};
  const babList = Array.isArray(data.babList)
    ? data.babList.filter(
        (b) => b && b.id && (!level || matchesLearningLevel(b.tingkat, level))
      )
    : [];

  const enriched = await Promise.all(
    babList.map(async (bab) => {
      try {
        const items = await fetchActiveMateriInBab(mapelId, bab.id);
        return {
          mapelId,
          mapelNama: data.nama || getMapelLabel(mapelId),
          id: bab.id,
          nomor: Number(bab.nomor) || Number(String(bab.id).replace(/[^\d]/g, '')) || 1,
          judul: bab.judul || bab.id,
          tingkat: normalizeAdminLevel(bab.tingkat),
          materiCount: items.length,
        };
      } catch {
        return {
          mapelId,
          mapelNama: data.nama || getMapelLabel(mapelId),
          id: bab.id,
          nomor: Number(bab.nomor) || Number(String(bab.id).replace(/[^\d]/g, '')) || 1,
          judul: bab.judul || bab.id,
          tingkat: normalizeAdminLevel(bab.tingkat),
          materiCount: 0,
        };
      }
    })
  );

  return sortBabItems(enriched);
};

// Ambil 1 dokumen materi untuk halaman edit
export const fetchSingleMateri = async (mapelId, babId, materiId) => {
  const ref = doc(db, 'materi', mapelId, babId, materiId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
};

// Normalisasi array latihanSoal agar sesuai skema JSON:
// [{ id, question, options: string[], answer: int, explanation }]
export const normalizeLatihanSoal = (rawList) => {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item) => item && typeof item === 'object' && String(item.question || '').trim())
    .map((item, idx) => {
      const options = Array.isArray(item.options)
        ? item.options.map((opt) => String(opt ?? '').trim())
        : [];
      const rawAnswer = Math.floor(Number(item.answer));
      const safeAnswer =
        Number.isFinite(rawAnswer) && rawAnswer >= 0
          ? Math.min(rawAnswer, Math.max(0, options.length - 1))
          : 0;
      return {
        id: String(item.id || `q${idx + 1}`).trim(),
        question: String(item.question || '').trim(),
        options,
        answer: safeAnswer,
        explanation: String(item.explanation ?? '').trim(),
      };
    });
};

// Tambah materi baru ke `materi/{mapelId}/{babId}/{uidOtomatis}`
export const createMateri = async (
  mapelId,
  babId,
  { judul, konten, status, index, tingkat, latihanSoal }
) => {
  const colRef = collection(db, 'materi', mapelId, babId);
  const payload = {
    createdAt: serverTimestamp(),
    judul: judul.trim(),
    konten: konten.trim(),
    status: status || 'Aktif',
    index: Math.max(0, Math.floor(Number(index) || 0)),
    latihanSoal: normalizeLatihanSoal(latihanSoal),
  };
  if (tingkat !== undefined) {
    payload.tingkat = normalizeAdminLevel(tingkat);
  }
  const createdRef = await addDoc(colRef, payload);
  return { id: createdRef.id, ...payload };
};

// Perbarui dokumen materi yang sudah ada
export const updateMateri = async (
  mapelId,
  babId,
  materiId,
  { judul, konten, status, index, tingkat, latihanSoal }
) => {
  const ref = doc(db, 'materi', mapelId, babId, materiId);
  const payload = {
    judul: judul.trim(),
    konten: konten.trim(),
    status: status || 'Aktif',
    index: Math.max(0, Math.floor(Number(index) || 0)),
  };
  if (tingkat !== undefined) {
    payload.tingkat = normalizeAdminLevel(tingkat);
  }
  if (latihanSoal !== undefined) {
    payload.latihanSoal = normalizeLatihanSoal(latihanSoal);
  }
  await updateDoc(ref, payload);
  return { id: materiId, ...payload };
};

// Hapus 1 dokumen materi
export const deleteMateri = async (mapelId, babId, materiId) => {
  const ref = doc(db, 'materi', mapelId, babId, materiId);
  await deleteDoc(ref);
};

// Pesan error ramah untuk izin Firestore yang belum di-deploy
export const formatFirestoreError = (error, fallback = 'Terjadi kesalahan pada Firestore.') => {
  if (error?.code === 'permission-denied') {
    return 'Izin Firestore ditolak. Pastikan rules untuk koleksi "materi" sudah di-publish di Firebase Console.';
  }
  return error?.message || fallback;
};

// ==================== MANAJEMEN MEDIA BAB (STORAGE + FIRESTORE) ====================
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
export const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'];
export const MAX_IMAGE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export const normalizeMediaName = (rawName) =>
  String(rawName || '')
    .trim()
    .toLowerCase()
    .replace(/\.[^/.]+$/, '') // hapus ekstensi bila berasal dari nama file
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '')
    .replace(/_+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '');

export const normalizeMediaNameKeepDotless = (rawName) =>
  String(rawName || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '')
    .replace(/_+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '');

export const formatFileSize = (bytes) => {
  const num = Number(bytes) || 0;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
};

const getSafeExtension = (file) => {
  const nameExt = String(file?.name || '').split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '');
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

export const validateMediaFile = (file) => {
  if (!file) throw new Error('Pilih file gambar atau video terlebih dahulu.');
  const mime = String(file.type || '').toLowerCase();

  if (ALLOWED_IMAGE_TYPES.includes(mime)) {
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      throw new Error('Ukuran gambar terlalu besar. Maksimal 15 MB.');
    }
    return { kind: 'image', contentType: mime };
  }

  if (ALLOWED_VIDEO_TYPES.includes(mime)) {
    if (file.size > MAX_VIDEO_SIZE_BYTES) {
      throw new Error('Ukuran video terlalu besar. Maksimal 50 MB.');
    }
    return { kind: 'video', contentType: mime };
  }

  throw new Error('Format tidak didukung. Gunakan JPG, PNG, WebP, GIF, MP4, WebM, OGG, atau MOV.');
};

export const formatStorageError = (error, fallback = 'Terjadi kesalahan pada Firebase Storage.') => {
  if (error?.code === 'storage/unauthorized') {
    return 'Izin Storage ditolak. Pastikan Firebase Storage rules untuk folder "materi" sudah di-publish di Firebase Console.';
  }
  if (error?.code === 'storage/canceled') {
    return 'Upload dibatalkan.';
  }
  if (error?.code === 'storage/quota-exceeded') {
    return 'Kuota Firebase Storage sudah penuh.';
  }
  return error?.message || fallback;
};

// Ambil semua media milik 1 bab dari Firestore: materi/{mapelId}/media (filter babId)
export const fetchMediaInBab = async (mapelId, babId) => {
  const mediaCol = collection(db, 'materi', mapelId, 'media');
  const q = query(mediaCol, where('babId', '==', babId));
  const snap = await getDocs(q);
  const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return items.sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || '')));
};

// Upload media ke Storage: materi/{mapelId}/{babId}/{fileName} & simpan metadata di Firestore
export const uploadMediaInBab = async (mapelId, babId, file, rawName, onProgress) => {
  const { kind, contentType } = validateMediaFile(file);
  const cleanName = normalizeMediaNameKeepDotless(rawName);
  if (!cleanName) {
    throw new Error('Nama media wajib diisi (huruf, angka, garis bawah, atau tanda hubung).');
  }

  const existing = await fetchMediaInBab(mapelId, babId);
  if (existing.some((item) => String(item.nama || '').toLowerCase() === cleanName)) {
    throw new Error(`Nama media "{${cleanName}}" sudah digunakan di bab ini. Gunakan nama lain.`);
  }

  const ext = getSafeExtension(file);
  const uniqueSuffix = Date.now().toString(36);
  const storageFileName = `${cleanName}_${uniqueSuffix}.${ext}`;
  const path = `materi/${mapelId}/${babId}/${storageFileName}`;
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

  const mediaCol = collection(db, 'materi', mapelId, 'media');
  const payload = {
    babId,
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
    // Jika penulisan metadata Firestore gagal, hapus file yang sudah terlanjur diupload agar tidak menjadi yatim
    await deleteObject(fileRef).catch(() => {});
    throw err;
  }
};

// Ubah nama shortcode media di Firestore ({nama_lama} -> {nama_baru})
export const renameMediaInBab = async (mapelId, babId, mediaId, newRawName) => {
  const cleanName = normalizeMediaNameKeepDotless(newRawName);
  if (!cleanName) {
    throw new Error('Nama media tidak boleh kosong.');
  }

  const existing = await fetchMediaInBab(mapelId, babId);
  const duplicate = existing.find(
    (item) => item.id !== mediaId && String(item.nama || '').toLowerCase() === cleanName
  );
  if (duplicate) {
    throw new Error(`Nama media "{${cleanName}}" sudah dipakai di bab ini.`);
  }

  const docRef = doc(db, 'materi', mapelId, 'media', mediaId);
  await updateDoc(docRef, {
    nama: cleanName,
    updatedAt: serverTimestamp(),
  });
  return cleanName;
};

// Hapus media dari Firebase Storage dan Firestore
export const deleteMediaInBab = async (mapelId, mediaItem) => {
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
  await deleteDoc(doc(db, 'materi', mapelId, 'media', mediaItem.id));
};
