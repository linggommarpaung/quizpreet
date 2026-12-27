// client/src/utils/presence.js
// Konstanta dan helper status online berbasis visibilitas tab (efisien & akurat).

export const PRESENCE_OFFLINE_DELAY_MS = 0; // Langsung offline seketika saat tab ditinggalkan
export const PRESENCE_HEARTBEAT_MS = 60_000; // Perbarui lastSeen setiap 60 detik hanya saat tab aktif
export const PRESENCE_STALE_WINDOW_MS = 150_000; // Dianggap offline bila lastSeen lebih dari 2,5 menit lalu

export const toPresenceMillis = (value) => {
  if (!value) return 0;
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value?.toDate === 'function') return value.toDate().getTime();
  if (typeof value?.seconds === 'number') {
    return value.seconds * 1000 + Math.floor((value.nanoseconds || 0) / 1e6);
  }
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : 0;
};

export const isUserPresenceOnline = (userObj, onlineUserIds = [], nowMs = Date.now()) => {
  if (!userObj) return false;
  const uid = userObj.uid || userObj.id;
  if (uid && Array.isArray(onlineUserIds) && onlineUserIds.includes(uid)) {
    return true;
  }
  if (!userObj.isOnline) return false;

  const lastSeenMs = toPresenceMillis(userObj.lastSeen || userObj.lastSeenMs);
  if (!lastSeenMs) {
    // Dokumen lama tanpa lastSeen tetap menghormati flag isOnline yang tertulis.
    return true;
  }
  return nowMs - lastSeenMs < PRESENCE_STALE_WINDOW_MS;
};
