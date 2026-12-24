import React, { createContext, useContext, useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { SOCKET_URL } from '../config/socketConfig';

const SocketContext = createContext(null);

export const useSocket = () => useContext(SocketContext);

export const SocketProvider = ({ children }) => {
  const { currentUser } = useAuth();
  const [socket, setSocket] = useState(null);
  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [totalUnreadCount, setTotalUnreadCount] = useState(0);
  const [unreadPerUser, setUnreadPerUser] = useState({}); // Format: { uid_teman: jumlah_unread }

  // 1. Efek Manajemen Koneksi Socket Global
  useEffect(() => {
    // Menghubungkan ke URL server mabar dinamis
    const newSocket = io(SOCKET_URL);
    setSocket(newSocket);

    // Dapatkan data user online secara berkala dari server
    newSocket.on('list_online_users', (userIds) => {
      setOnlineUserIds(userIds);
    });

    return () => {
      newSocket.disconnect();
    };
  }, []);

  // 2. Efek Sinkronisasi Emit Kehadiran (Presence) jika User Login
  useEffect(() => {
    if (socket && currentUser) {
      // Mengabarkan ke server mabar kalau user ini aktif di aplikasi
      socket.emit('user_online', {
        uid: currentUser.uid,
        name: currentUser.username || currentUser.name || 'Siswa'
      });
    }
  }, [socket, currentUser]);

  // 3. [DUMMY SEMENTARA] Pemantauan collectionGroup `messages` dinonaktifkan sementara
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
