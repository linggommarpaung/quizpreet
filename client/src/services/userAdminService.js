// client/src/services/userAdminService.js
// Service Firestore khusus manajemen pengguna di Admin Panel (koleksi: users/{uid}).

import {
  collection,
  doc,
  getDocs,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import { db } from '../config/firebaseConfig';
import { isUserPresenceOnline, toPresenceMillis } from '../utils/presence';

const toMillis = (value) => {
  if (!value) return 0;
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value?.toDate === 'function') return value.toDate().getTime();
  if (typeof value?.seconds === 'number') return value.seconds * 1000;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : 0;
};

export const formatJoinedDate = (value) => {
  const ms = toMillis(value);
  if (!ms) return '—';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return '—';
  }
};

export const normalizeUserDoc = (id, data = {}) => {
  const rawRole = String(data.role || 'regular').trim().toLowerCase();
  const role = rawRole === 'admin' ? 'admin' : 'regular';
  const name = String(data.name || data.displayName || '').trim() || 'Pelajar';
  const email = String(data.email || '').trim();
  const username =
    String(data.username || '').trim() ||
    (email ? email.split('@')[0] : id.slice(0, 8));

  return {
    id,
    uid: data.uid || id,
    name,
    username,
    email,
    photoURL: String(data.photoURL || '').trim(),
    role,
    level: Number.isFinite(Number(data.level)) ? Number(data.level) : 1,
    score: Number.isFinite(Number(data.score)) ? Number(data.score) : 0,
    exp: Number.isFinite(Number(data.exp)) ? Number(data.exp) : 0,
    koin: Number.isFinite(Number(data.koin)) ? Number(data.koin) : 0,
    streak: Number.isFinite(Number(data.streak)) ? Number(data.streak) : 0,
    isOnline: isUserPresenceOnline(data),
    lastSeenMs: toPresenceMillis(data.lastSeen),
    emailVerified: Boolean(data.emailVerified),
    createdAtMs: toMillis(data.createdAt),
    joinedAt: formatJoinedDate(data.createdAt),
  };
};

// Ambil seluruh dokumen pengguna dari koleksi Firestore `users`
export const fetchAllUsers = async () => {
  const snap = await getDocs(collection(db, 'users'));
  const list = snap.docs.map((docSnap) => normalizeUserDoc(docSnap.id, docSnap.data()));

  // Urutkan pengguna terbaru lebih dulu, fallback berdasarkan username
  return list.sort((a, b) => {
    if (b.createdAtMs !== a.createdAtMs) return b.createdAtMs - a.createdAtMs;
    return a.username.localeCompare(b.username);
  });
};

// Hitung ringkasan statistik pengguna untuk kartu KPI Admin Dashboard
export const computeUsersSummary = (users = []) => {
  const now = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  let onlineUsers = 0;
  let adminCount = 0;
  let regularCount = 0;
  let verifiedCount = 0;
  let newThisWeek = 0;

  users.forEach((user) => {
    if (user.isOnline) onlineUsers += 1;
    if (user.role === 'admin') adminCount += 1;
    else regularCount += 1;
    if (user.emailVerified) verifiedCount += 1;
    if (user.createdAtMs > 0 && now - user.createdAtMs <= sevenDaysMs) {
      newThisWeek += 1;
    }
  });

  return {
    totalUsers: users.length,
    onlineUsers,
    adminCount,
    regularCount,
    verifiedCount,
    newThisWeek,
  };
};

export const fetchUsersSummaryStats = async () => {
  const users = await fetchAllUsers();
  return computeUsersSummary(users);
};

// Ubah role pengguna (`admin` / `regular`) di Firestore
export const updateUserRole = async (userId, nextRole) => {
  const safeRole = nextRole === 'admin' ? 'admin' : 'regular';
  await updateDoc(doc(db, 'users', userId), { role: safeRole });
  return safeRole;
};

// Hapus dokumen pengguna dari Firestore (catatan: tidak menghapus akun Auth)
export const deleteUserDocument = async (userId) => {
  await deleteDoc(doc(db, 'users', userId));
};

export const formatUserFirestoreError = (
  error,
  fallback = 'Terjadi kesalahan saat mengakses data pengguna di Firestore.'
) => {
  if (error?.code === 'permission-denied') {
    return 'Izin Firestore ditolak. Pastikan akun ini memiliki role "admin" dan rules koleksi "users" sudah di-publish.';
  }
  return error?.message || fallback;
};
