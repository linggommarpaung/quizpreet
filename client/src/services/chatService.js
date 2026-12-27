// client/src/services/chatService.js
// Layanan obrolan real-time Firestore:
// - Global chat: globalChat/{uid} (snapshot pesan terakhir) & globalChat/{uid}/pesan/{msgId} (riwayat penuh)
// - Privat chat: privatChat/dichat/{pairId}/{msgId} dengan pairId = [uid1, uid2].sort().join('_')

import {
  addDoc,
  collection,
  collectionGroup,
  doc,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebaseConfig';

export const CHAT_MAX_LENGTH = 1000;
export const CHAT_PREVIEW_MAX_LENGTH = 120;
export const CHAT_COOLDOWN_MS = 900;
const GLOBAL_CHAT_DISPLAY_LIMIT = 250;

export const buildMessagePreview = (text, maxLength = CHAT_PREVIEW_MAX_LENGTH) => {
  const singleLine = String(text || '').replace(/\s+/g, ' ').trim();
  if (singleLine.length <= maxLength) return singleLine;
  return `${singleLine.slice(0, Math.max(1, maxLength - 3)).trimEnd()}...`;
};

export const buildPrivatePairId = (uid1, uid2) =>
  [String(uid1 || '').trim(), String(uid2 || '').trim()].sort().join('_');

export const getSafeAvatarUrl = (rawUrl) => {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1000) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
};

export const getChatTimeMillis = (value) => {
  if (!value) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value?.seconds === 'number') {
    return value.seconds * 1000 + Math.floor((value.nanoseconds || 0) / 1e6);
  }
  if (value instanceof Date) return value.getTime();
  const parsed = Date.parse(String(value));
  return Number.isNaN(parsed) ? 0 : parsed;
};

const normalizeMessageText = (rawText) => {
  const cleaned = String(rawText || '').trim();
  if (!cleaned) {
    throw new Error('Pesan tidak boleh kosong.');
  }
  if (cleaned.length > CHAT_MAX_LENGTH) {
    throw new Error(`Pesan maksimal ${CHAT_MAX_LENGTH} karakter.`);
  }
  return cleaned;
};

const sanitizeChatMeta = (user) => {
  const rawName = String(user?.name || user?.displayName || 'Siswa').trim();
  const rawUsername = String(user?.username || 'pelajar').trim();
  return {
    name: rawName.slice(0, 80) || 'Siswa',
    username: rawUsername.slice(0, 15) || 'pelajar',
    photoURL: getSafeAvatarUrl(user?.photoURL || ''),
  };
};

export const subscribeGlobalMessages = (onMessages, onError) => {
  // Tanpa where/orderBy agar tidak memerlukan composite index manual di Firebase Console.
  const q = collectionGroup(db, 'pesan');
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .filter((d) => {
          const segments = d.ref.path.split('/');
          // Pastikan hanya membaca dokumen dari globalChat/{uid}/pesan/{msgId}
          return segments.length === 4 && segments[0] === 'globalChat' && segments[2] === 'pesan';
        })
        .map((d) => {
          const data = d.data() || {};
          const pathUid = d.ref.path.split('/')[1] || '';
          const pesan = typeof data.pesan === 'string' ? data.pesan : '';
          const millis = getChatTimeMillis(data.time) || Date.now();
          return {
            id: `${pathUid}_${d.id}`,
            docId: d.id,
            uid: typeof data.uid === 'string' ? data.uid : pathUid,
            pesan,
            text: pesan,
            time: data.time || null,
            createdAt: millis,
            name: typeof data.name === 'string' && data.name.trim() ? data.name : 'Siswa',
            username: typeof data.username === 'string' && data.username.trim() ? data.username : 'pelajar',
            photoURL: getSafeAvatarUrl(data.photoURL),
          };
        })
        .sort((a, b) => a.createdAt - b.createdAt);

      const limited =
        rows.length > GLOBAL_CHAT_DISPLAY_LIMIT
          ? rows.slice(rows.length - GLOBAL_CHAT_DISPLAY_LIMIT)
          : rows;

      onMessages(limited);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
};

export const sendGlobalMessage = async (currentUser, rawText) => {
  if (!currentUser?.uid) {
    throw new Error('Kamu harus login terlebih dahulu untuk mengirim pesan.');
  }
  const pesan = normalizeMessageText(rawText);
  const meta = sanitizeChatMeta(currentUser);

  const payload = {
    uid: currentUser.uid,
    pesan,
    time: serverTimestamp(),
    name: meta.name,
    username: meta.username,
    photoURL: meta.photoURL,
  };

  // Simpan pesan terbaru di globalChat/{uid} sekaligus riwayat penuh di globalChat/{uid}/pesan/{msgId}
  const batch = writeBatch(db);
  const parentRef = doc(db, 'globalChat', currentUser.uid);
  const historyRef = doc(collection(db, 'globalChat', currentUser.uid, 'pesan'));
  batch.set(parentRef, payload);
  batch.set(historyRef, payload);
  await batch.commit();
};

export const subscribePrivateMessages = (currentUid, otherUid, onMessages, onError) => {
  if (!currentUid || !otherUid || currentUid === otherUid) {
    onMessages([]);
    return () => {};
  }
  const pairId = buildPrivatePairId(currentUid, otherUid);
  const msgsRef = collection(db, 'privatChat', 'dichat', pairId);
  const q = query(msgsRef, orderBy('time', 'asc'));

  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => {
        const data = d.data() || {};
        const pesan = typeof data.pesan === 'string' ? data.pesan : '';
        const millis = getChatTimeMillis(data.time) || Date.now();
        return {
          id: d.id,
          uid: typeof data.uid === 'string' ? data.uid : '',
          recipientUid: typeof data.recipientUid === 'string' ? data.recipientUid : '',
          pesan,
          text: pesan,
          time: data.time || null,
          createdAt: millis,
          participants: Array.isArray(data.participants) ? data.participants : [],
          status: data.status === 'read' ? 'read' : 'sent',
        };
      });
      onMessages(rows);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
};

export const sendPrivateMessage = async (currentUid, recipientUid, rawText, senderName = '') => {
  if (!currentUid) {
    throw new Error('Kamu harus login terlebih dahulu untuk mengirim pesan.');
  }
  if (!recipientUid || currentUid === recipientUid) {
    throw new Error('Tujuan pesan tidak valid.');
  }
  const pesan = normalizeMessageText(rawText);
  const pairId = buildPrivatePairId(currentUid, recipientUid);
  const participants = [currentUid, recipientUid].sort();
  const preview = buildMessagePreview(pesan);
  const safeSenderName = String(senderName || '').trim().slice(0, 80);

  const msgsRef = collection(db, 'privatChat', 'dichat', pairId);
  await addDoc(msgsRef, {
    uid: currentUid,
    recipientUid,
    pesan,
    time: serverTimestamp(),
    participants,
    status: 'sent',
  });

  // Perbarui ringkasan inbox kedua pengguna (best-effort agar tetap kompatibel walau rules belum diperbarui)
  const senderInboxRef = doc(db, 'users', currentUid, 'chatInbox', recipientUid);
  const recipientInboxRef = doc(db, 'users', recipientUid, 'chatInbox', currentUid);

  Promise.all([
    setDoc(
      senderInboxRef,
      {
        peerUid: recipientUid,
        lastMessage: preview,
        lastSenderUid: currentUid,
        lastSenderName: safeSenderName,
        lastMessageAt: serverTimestamp(),
        unreadCount: 0,
      },
      { merge: true }
    ),
    setDoc(
      recipientInboxRef,
      {
        peerUid: currentUid,
        lastMessage: preview,
        lastSenderUid: currentUid,
        lastSenderName: safeSenderName,
        lastMessageAt: serverTimestamp(),
        unreadCount: increment(1),
      },
      { merge: true }
    ),
  ]).catch(() => {});
};

export const subscribeChatInbox = (currentUid, onInbox, onError) => {
  if (!currentUid) {
    onInbox({});
    return () => {};
  }

  const inboxRef = collection(db, 'users', currentUid, 'chatInbox');
  return onSnapshot(
    inboxRef,
    (snap) => {
      const map = {};
      snap.docs.forEach((d) => {
        const data = d.data() || {};
        const peerUid = typeof data.peerUid === 'string' && data.peerUid ? data.peerUid : d.id;
        const rawUnread = Number(data.unreadCount);
        map[peerUid] = {
          peerUid,
          lastMessage: typeof data.lastMessage === 'string' ? data.lastMessage : '',
          lastSenderUid: typeof data.lastSenderUid === 'string' ? data.lastSenderUid : '',
          lastSenderName: typeof data.lastSenderName === 'string' ? data.lastSenderName : '',
          lastMessageAtMs: getChatTimeMillis(data.lastMessageAt),
          unreadCount:
            Number.isFinite(rawUnread) && rawUnread > 0 ? Math.floor(rawUnread) : 0,
        };
      });
      onInbox(map);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
};

export const markPrivateInboxRead = async (currentUid, peerUid) => {
  if (!currentUid || !peerUid || currentUid === peerUid) return;
  const inboxRef = doc(db, 'users', currentUid, 'chatInbox', peerUid);
  await setDoc(inboxRef, { unreadCount: 0 }, { merge: true });
};

export const markPrivateMessagesRead = async (currentUid, otherUid, messages) => {
  if (!currentUid || !otherUid || !Array.isArray(messages) || messages.length === 0) return;

  const unreadDocs = messages.filter(
    (msg) => msg?.id && msg.recipientUid === currentUid && msg.status !== 'read'
  );
  if (unreadDocs.length === 0) return;

  const pairId = buildPrivatePairId(currentUid, otherUid);
  const batch = writeBatch(db);
  unreadDocs.slice(0, 100).forEach((msg) => {
    const msgRef = doc(db, 'privatChat', 'dichat', pairId, msg.id);
    batch.update(msgRef, { status: 'read' });
  });
  await batch.commit();
};
