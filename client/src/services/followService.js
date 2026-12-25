// client/src/services/followService.js
// Layanan follow/unfollow atomik menggunakan subkoleksi:
// - users/{uid}/following/{targetUid} -> { uid: targetUid, followedAt: serverTimestamp() }
// - users/{targetUid}/followers/{uid} -> { uid: uid, followedAt: serverTimestamp() }

import { doc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '../config/firebaseConfig';

/**
 * Mengikuti pengguna lain secara atomik (menulis kedua sisi dalam satu batch).
 */
export const followUser = async (currentUid, targetUid) => {
  if (!currentUid || !targetUid || currentUid === targetUid) {
    throw new Error('ID pengguna tidak valid untuk follow.');
  }

  const batch = writeBatch(db);
  const myFollowingRef = doc(db, 'users', currentUid, 'following', targetUid);
  const targetFollowerRef = doc(db, 'users', targetUid, 'followers', currentUid);

  batch.set(myFollowingRef, {
    uid: targetUid,
    followedAt: serverTimestamp(),
  });
  batch.set(targetFollowerRef, {
    uid: currentUid,
    followedAt: serverTimestamp(),
  });

  await batch.commit();
};

/**
 * Berhenti mengikuti pengguna lain secara atomik (menghapus kedua sisi dalam satu batch).
 */
export const unfollowUser = async (currentUid, targetUid) => {
  if (!currentUid || !targetUid || currentUid === targetUid) {
    throw new Error('ID pengguna tidak valid untuk unfollow.');
  }

  const batch = writeBatch(db);
  const myFollowingRef = doc(db, 'users', currentUid, 'following', targetUid);
  const targetFollowerRef = doc(db, 'users', targetUid, 'followers', currentUid);

  batch.delete(myFollowingRef);
  batch.delete(targetFollowerRef);

  await batch.commit();
};

/**
 * Menghapus pengikut secara atomik dari kedua sisi.
 */
export const removeFollower = async (currentUid, followerUid) => {
  if (!currentUid || !followerUid || currentUid === followerUid) {
    throw new Error('ID pengguna tidak valid untuk menghapus pengikut.');
  }

  const batch = writeBatch(db);
  const myFollowerRef = doc(db, 'users', currentUid, 'followers', followerUid);
  const otherFollowingRef = doc(db, 'users', followerUid, 'following', currentUid);

  batch.delete(myFollowerRef);
  batch.delete(otherFollowingRef);

  await batch.commit();
};

/**
 * Mengubah timestamp Firestore / millis / Date menjadi milidetik untuk pengurutan.
 */
export const getTimestampMillis = (ts) => {
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  if (typeof ts === 'number') return ts;
  const parsed = new Date(ts).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
};

/**
 * Format timestamp follow menjadi teks ringkas bahasa Indonesia.
 */
export const formatFollowTimestamp = (ts) => {
  const millis = getTimestampMillis(ts);
  if (!millis) return 'Baru saja';
  const date = new Date(millis);
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};
