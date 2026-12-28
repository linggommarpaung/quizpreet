// client/src/contexts/SocketContext.jsx
// Mengelola koneksi Socket.IO, status online instan berbasis tab aktif,
// indikator sedang mengetik khusus chat pribadi, serta notifikasi pesan real-time.

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { toast } from 'react-hot-toast';
import { db } from '../config/firebaseConfig';
import { useAuth } from './AuthContext';
import { SOCKET_URL } from '../config/socketConfig';
import { subscribeChatInbox, buildMessagePreview } from '../services/chatService';
import { playMessageNotificationSound } from '../utils/sound';
import { PRESENCE_HEARTBEAT_MS } from '../utils/presence';
import {
  getNotificationPermission,
  getChatNotificationsEnabled,
  setChatNotificationsEnabled as persistChatNotificationsEnabled,
  isQuietNotificationPath,
  NOTIF_PREF_CHANGE_EVENT,
  registerNotificationServiceWorker,
  requestBrowserNotificationPermission,
  showSystemNotification,
} from '../utils/notifications';

const SocketContext = createContext(null);

export const useSocket = () => useContext(SocketContext);

const readSoundPrefs = () => {
  try {
    const enabledRaw = localStorage.getItem('qp_sound_enabled');
    const volumeRaw = parseFloat(localStorage.getItem('qp_sound_volume'));
    const enabled = enabledRaw === null ? true : enabledRaw === 'true';
    const volume = Number.isFinite(volumeRaw) ? Math.max(0, Math.min(1, volumeRaw)) : 0.6;
    return { enabled, volume };
  } catch {
    return { enabled: true, volume: 0.6 };
  }
};

const getInitialNotificationPermission = () => getNotificationPermission();

export const SocketProvider = ({ children }) => {
  const { currentUser, isEmailVerified } = useAuth();
  const [socket, setSocket] = useState(null);
  const [isSocketConnected, setIsSocketConnected] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [typingByUser, setTypingByUser] = useState({});
  const [inboxByUser, setInboxByUser] = useState({});
  const [unreadPerUser, setUnreadPerUser] = useState({});
  const [totalUnreadCount, setTotalUnreadCount] = useState(0);
  const [inboxPermissionDenied, setInboxPermissionDenied] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState(
    getInitialNotificationPermission
  );
  const [chatNotifEnabled, setChatNotifEnabledState] = useState(getChatNotificationsEnabled);

  const userNameRef = useRef('Siswa');
  const currentOnlineStateRef = useRef(null);
  const lastDbWriteAtRef = useRef(0);
  const activeChatRoomUidRef = useRef(null);
  const chatNotifEnabledRef = useRef(getChatNotificationsEnabled());
  const notifSuppressedRef = useRef(false);
  const inboxInitializedRef = useRef(false);
  const prevInboxRef = useRef({});
  const typingTimersRef = useRef(new Map());

  useEffect(() => {
    userNameRef.current = currentUser?.username || currentUser?.name || 'Siswa';
  }, [currentUser?.username, currentUser?.name]);

  const setActiveChatRoomUid = useCallback((peerUid) => {
    activeChatRoomUidRef.current = peerUid || null;
  }, []);

  const setChatNotifEnabled = useCallback((enabled) => {
    const next = persistChatNotificationsEnabled(enabled);
    chatNotifEnabledRef.current = next;
    setChatNotifEnabledState(next);
    return next;
  }, []);

  const setNotifSuppressed = useCallback((suppressed) => {
    notifSuppressedRef.current = Boolean(suppressed);
  }, []);

  const requestNotificationPermission = useCallback(async () => {
    const result = await requestBrowserNotificationPermission();
    setNotificationPermission(result);
    return result;
  }, []);

  // Daftarkan Service Worker notifikasi & sinkronkan izin + preferensi + klik notifikasi ke aplikasi
  useEffect(() => {
    registerNotificationServiceWorker();

    const syncPermission = () => {
      setNotificationPermission(getNotificationPermission());
    };

    const syncPref = (event) => {
      const next =
        typeof event?.detail?.enabled === 'boolean'
          ? event.detail.enabled
          : getChatNotificationsEnabled();
      chatNotifEnabledRef.current = next;
      setChatNotifEnabledState(next);
    };

    const handleSwMessage = (event) => {
      const payload = event?.data;
      if (payload?.type === 'QP_OPEN_CHAT') {
        window.dispatchEvent(
          new CustomEvent('qp-open-chat', {
            detail: { peerUid: payload.peerUid || '', url: payload.url || '/chat' },
          })
        );
      }
    };

    window.addEventListener('focus', syncPermission);
    document.addEventListener('visibilitychange', syncPermission);
    window.addEventListener(NOTIF_PREF_CHANGE_EVENT, syncPref);
    const hasSw = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
    if (hasSw) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    return () => {
      window.removeEventListener('focus', syncPermission);
      document.removeEventListener('visibilitychange', syncPermission);
      window.removeEventListener(NOTIF_PREF_CHANGE_EVENT, syncPref);
      if (hasSw) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, []);

  const emitTypingStart = useCallback(
    (recipientUid) => {
      if (!socket || !currentUser?.uid || !recipientUid || recipientUid === currentUser.uid) {
        return;
      }
      socket.emit('typing_start', {
        senderUid: currentUser.uid,
        recipientUid,
      });
    },
    [socket, currentUser?.uid]
  );

  const emitTypingStop = useCallback(
    (recipientUid) => {
      if (!socket || !currentUser?.uid || !recipientUid || recipientUid === currentUser.uid) {
        return;
      }
      socket.emit('typing_stop', {
        senderUid: currentUser.uid,
        recipientUid,
      });
    },
    [socket, currentUser?.uid]
  );

  // 1. Efek Manajemen Koneksi Socket Global + Indikator Sedang Mengetik (khusus chat pribadi)
  useEffect(() => {
    const newSocket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 10000,
    });
    setSocket(newSocket);
    setIsSocketConnected(Boolean(newSocket.connected));

    const handleSocketConnect = () => setIsSocketConnected(true);
    const handleSocketDisconnect = () => setIsSocketConnected(false);
    const handleSocketError = () => setIsSocketConnected(false);

    newSocket.on('connect', handleSocketConnect);
    newSocket.on('disconnect', handleSocketDisconnect);
    newSocket.on('connect_error', handleSocketError);

    const typingTimers = typingTimersRef.current;

    const clearSenderTyping = (senderUid) => {
      const prevTimer = typingTimers.get(senderUid);
      if (prevTimer) {
        window.clearTimeout(prevTimer);
        typingTimers.delete(senderUid);
      }
      setTypingByUser((prev) => {
        if (!prev[senderUid]) return prev;
        const next = { ...prev };
        delete next[senderUid];
        return next;
      });
    };

    newSocket.on('list_online_users', (userIds) => {
      const safeIds = Array.isArray(userIds) ? userIds : [];
      setOnlineUserIds(safeIds);
      // Hapus status mengetik bila pengirim langsung offline
      setTypingByUser((prev) => {
        const keys = Object.keys(prev);
        if (keys.length === 0) return prev;
        let changed = false;
        const next = { ...prev };
        keys.forEach((uid) => {
          if (!safeIds.includes(uid)) {
            delete next[uid];
            const timerId = typingTimers.get(uid);
            if (timerId) {
              window.clearTimeout(timerId);
              typingTimers.delete(uid);
            }
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    });

    newSocket.on('private_typing', ({ senderUid, isTyping }) => {
      if (!senderUid || typeof senderUid !== 'string') return;
      if (isTyping) {
        const prevTimer = typingTimers.get(senderUid);
        if (prevTimer) window.clearTimeout(prevTimer);
        setTypingByUser((prev) => (prev[senderUid] ? prev : { ...prev, [senderUid]: true }));
        const autoClearId = window.setTimeout(() => {
          clearSenderTyping(senderUid);
        }, 4000);
        typingTimers.set(senderUid, autoClearId);
      } else {
        clearSenderTyping(senderUid);
      }
    });

    return () => {
      newSocket.off('connect', handleSocketConnect);
      newSocket.off('disconnect', handleSocketDisconnect);
      newSocket.off('connect_error', handleSocketError);
      typingTimers.forEach((timerId) => window.clearTimeout(timerId));
      typingTimers.clear();
      newSocket.disconnect();
    };
  }, []);

  // 2. Efek Presence Instan via Socket.IO + sinkronisasi Firestore:
  // Langsung Offline saat meninggalkan tab (tanpa delay), langsung Online saat tab dibuka kembali.
  useEffect(() => {
    const uid = currentUser?.uid;
    if (!uid || !isEmailVerified) {
      currentOnlineStateRef.current = null;
      return undefined;
    }

    const userDocRef = doc(db, 'users', uid);

    const emitSocketPresence = (online) => {
      if (!socket) return;
      if (online) {
        socket.emit('user_online', {
          uid,
          name: userNameRef.current,
        });
      } else {
        socket.emit('user_offline', { uid });
      }
    };

    const writeFirestorePresence = (online, force = false) => {
      const now = Date.now();
      const unchanged = currentOnlineStateRef.current === online;
      if (unchanged && !force) return;
      if (unchanged && force && now - lastDbWriteAtRef.current < PRESENCE_HEARTBEAT_MS - 5000) {
        return;
      }

      currentOnlineStateRef.current = online;
      lastDbWriteAtRef.current = now;

      updateDoc(userDocRef, {
        isOnline: online,
        lastSeen: serverTimestamp(),
      }).catch(() => {});
    };

    const setOnlineNow = (forceHeartbeat = false) => {
      emitSocketPresence(true);
      writeFirestorePresence(true, forceHeartbeat);
    };

    const setOfflineNow = () => {
      emitSocketPresence(false);
      writeFirestorePresence(false, false);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setOnlineNow(false);
      } else {
        setOfflineNow();
      }
    };

    const handleFocus = () => {
      if (document.visibilityState === 'visible') {
        setOnlineNow(false);
      }
    };

    const handlePageHide = () => {
      setOfflineNow();
    };

    const handleConnect = () => {
      if (document.visibilityState === 'visible') {
        emitSocketPresence(true);
      }
    };

    if (document.visibilityState === 'visible') {
      setOnlineNow(true);
    } else {
      setOfflineNow();
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);
    socket?.on('connect', handleConnect);

    const heartbeatId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        writeFirestorePresence(true, true);
      }
    }, PRESENCE_HEARTBEAT_MS);

    return () => {
      window.clearInterval(heartbeatId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      socket?.off('connect', handleConnect);
    };
  }, [socket, currentUser?.uid, isEmailVerified]);

  // 3. Sinkronisasi real-time ringkasan inbox pesan (unread count, preview, suara & notifikasi)
  useEffect(() => {
    const uid = currentUser?.uid;
    inboxInitializedRef.current = false;
    prevInboxRef.current = {};

    if (!uid || !isEmailVerified) {
      setInboxByUser({});
      setUnreadPerUser({});
      setTotalUnreadCount(0);
      setInboxPermissionDenied(false);
      return undefined;
    }

    const triggerIncomingAlert = (entry) => {
      // Jika notifikasi dimatikan di Pengaturan (default: mati), jangan tampilkan suara/toast/bar.
      if (!chatNotifEnabledRef.current) return;

      // Mode senyap otomatis saat berada di Materi, Quiz, atau sedang mabar.
      const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
      if (notifSuppressedRef.current || isQuietNotificationPath(currentPath)) return;

      const senderName = entry.lastSenderName || 'Teman';
      const preview = buildMessagePreview(entry.lastMessage || 'Pesan baru', 80);
      const isTabHidden = document.visibilityState === 'hidden';
      const isViewingThisRoom = !isTabHidden && activeChatRoomUidRef.current === entry.peerUid;

      if (isViewingThisRoom) return;

      const { enabled, volume } = readSoundPrefs();
      if (enabled && volume > 0) {
        playMessageNotificationSound(volume);
      }

      // Tampilkan di notification bar OS/browser (baik saat tab tersembunyi
      // maupun saat berada di halaman lain selain ruang obrolan pengirim).
      showSystemNotification({
        title: senderName,
        body: preview,
        tag: `qp-chat-${entry.peerUid}`,
        peerUid: entry.peerUid,
      });

      // Saat pengguna masih membuka aplikasi di halaman lain, tampilkan juga toast ringan
      if (!isTabHidden) {
        toast(`${senderName}: ${preview}`, {
          id: `qp-msg-${entry.peerUid}`,
          icon: '💬',
          duration: 3800,
        });
      }
    };

    const unsubscribe = subscribeChatInbox(
      uid,
      (nextMap) => {
        const nextUnread = {};
        let total = 0;

        Object.values(nextMap).forEach((entry) => {
          const count = entry.unreadCount || 0;
          if (count > 0) {
            nextUnread[entry.peerUid] = count;
            total += count;
          }

          if (inboxInitializedRef.current) {
            const prev = prevInboxRef.current[entry.peerUid];
            const isIncoming = entry.lastSenderUid && entry.lastSenderUid !== uid;
            const isNewerTimestamp =
              entry.lastMessageAtMs > (prev?.lastMessageAtMs || 0);
            const unreadIncreased = count > (prev?.unreadCount || 0);

            if (isIncoming && (isNewerTimestamp || unreadIncreased)) {
              triggerIncomingAlert(entry);
            }
          }
        });

        prevInboxRef.current = nextMap;
        inboxInitializedRef.current = true;
        setInboxPermissionDenied(false);
        setInboxByUser(nextMap);
        setUnreadPerUser(nextUnread);
        setTotalUnreadCount(total);
      },
      (err) => {
        if (err?.code === 'permission-denied') {
          setInboxPermissionDenied(true);
          console.warn(
            'Akses chatInbox belum diizinkan. Perbarui firestore.rules di Firebase Console.'
          );
        } else {
          console.error('Gagal memantau ringkasan pesan:', err);
        }
      }
    );

    return () => unsubscribe();
  }, [currentUser?.uid, isEmailVerified]);

  return (
    <SocketContext.Provider
      value={{
        socket,
        isSocketConnected,
        onlineUserIds,
        typingByUser,
        emitTypingStart,
        emitTypingStop,
        inboxByUser,
        unreadPerUser,
        totalUnreadCount,
        inboxPermissionDenied,
        setActiveChatRoomUid,
        notificationPermission,
        requestNotificationPermission,
        chatNotifEnabled,
        setChatNotifEnabled,
        setNotifSuppressed,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};
