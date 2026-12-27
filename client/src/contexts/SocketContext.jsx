// client/src/contexts/SocketContext.jsx
// Mengelola koneksi Socket.IO dan status kehadiran (online/offline) berbasis tab aktif secara efisien.

import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../config/firebaseConfig';
import { useAuth } from './AuthContext';
import { SOCKET_URL } from '../config/socketConfig';
import {
  PRESENCE_HEARTBEAT_MS,
  PRESENCE_OFFLINE_DELAY_MS,
} from '../utils/presence';

const SocketContext = createContext(null);

export const useSocket = () => useContext(SocketContext);

export const SocketProvider = ({ children }) => {
  const { currentUser, isEmailVerified } = useAuth();
  const [socket, setSocket] = useState(null);
  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [totalUnreadCount, setTotalUnreadCount] = useState(0);
  const [unreadPerUser, setUnreadPerUser] = useState({}); // Format: { uid_teman: jumlah_unread }

  const userNameRef = useRef('Siswa');
  const currentOnlineStateRef = useRef(null);
  const lastDbWriteAtRef = useRef(0);
  const offlineTimerRef = useRef(null);

  useEffect(() => {
    userNameRef.current = currentUser?.username || currentUser?.name || 'Siswa';
  }, [currentUser?.username, currentUser?.name]);

  // 1. Efek Manajemen Koneksi Socket Global
  useEffect(() => {
    const newSocket = io(SOCKET_URL);
    setSocket(newSocket);

    newSocket.on('list_online_users', (userIds) => {
      setOnlineUserIds(Array.isArray(userIds) ? userIds : []);
    });

    return () => {
      newSocket.disconnect();
    };
  }, []);

  // 2. Efek Presence Cerdas: aktif saat tab dibuka, otomatis offline 10 detik setelah tab ditinggalkan
  useEffect(() => {
    const uid = currentUser?.uid;
    if (!uid || !isEmailVerified) {
      currentOnlineStateRef.current = null;
      return undefined;
    }

    const userDocRef = doc(db, 'users', uid);

    const clearOfflineTimer = () => {
      if (offlineTimerRef.current) {
        window.clearTimeout(offlineTimerRef.current);
        offlineTimerRef.current = null;
      }
    };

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
      clearOfflineTimer();
      emitSocketPresence(true);
      writeFirestorePresence(true, forceHeartbeat);
    };

    const setOfflineNow = () => {
      clearOfflineTimer();
      emitSocketPresence(false);
      writeFirestorePresence(false, false);
    };

    const scheduleOffline = () => {
      clearOfflineTimer();
      offlineTimerRef.current = window.setTimeout(() => {
        if (document.visibilityState === 'hidden') {
          setOfflineNow();
        }
      }, PRESENCE_OFFLINE_DELAY_MS);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setOnlineNow(false);
      } else {
        scheduleOffline();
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

    // Status awal saat pengguna aktif & tab terbuka
    if (document.visibilityState === 'visible') {
      setOnlineNow(true);
    } else {
      scheduleOffline();
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);
    socket?.on('connect', handleConnect);

    // Heartbeat hemat kuota: hanya memperbarui lastSeen setiap 60 detik bila tab sedang terlihat
    const heartbeatId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        writeFirestorePresence(true, true);
      }
    }, PRESENCE_HEARTBEAT_MS);

    return () => {
      clearOfflineTimer();
      window.clearInterval(heartbeatId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      socket?.off('connect', handleConnect);
    };
  }, [socket, currentUser?.uid, isEmailVerified]);

  // 3. Pemantauan unread placeholder
  useEffect(() => {
    setTotalUnreadCount(0);
    setUnreadPerUser({});
  }, [currentUser?.uid]);

  return (
    <SocketContext.Provider value={{ socket, onlineUserIds, totalUnreadCount, unreadPerUser }}>
      {children}
    </SocketContext.Provider>
  );
};
