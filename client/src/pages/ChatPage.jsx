// client/src/pages/ChatPage.jsx
// Halaman obrolan utama (diakses dari tombol tengah bottom navigation bar).

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useOutletContext, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { useAppSettings } from '../contexts/AppSettingsContext';
import { useSocket } from '../contexts/SocketContext';
import ChatDashboardSection from '../components/ui/ChatDashboardSection';
import {
  CHAT_COOLDOWN_MS,
  CHAT_MAX_LENGTH,
  subscribeGlobalMessages,
  sendGlobalMessage,
} from '../services/chatService';
import styles from './ChatPage.module.css';

const ChatPage = () => {
  const outletContext = useOutletContext() || {};
  const { setHideBottomNav } = outletContext;
  const location = useLocation();
  const navigate = useNavigate();
  const { onlineUserIds } = useSocket();
  const { currentUser } = useAuth();
  const { forumDiskusi = true } = useAppSettings() || {};

  const [initialChatUserId, setInitialChatUserId] = useState(() => {
    if (location.state?.openChatUserId) return location.state.openChatUserId;
    try {
      const params = new URLSearchParams(location.search);
      return params.get('user') || null;
    } catch {
      return null;
    }
  });
  const [chatMessages, setChatMessages] = useState([]);
  const [loadingGlobalChat, setLoadingGlobalChat] = useState(true);
  const [globalChatPermissionDenied, setGlobalChatPermissionDenied] = useState(false);
  const [sendingGlobalChat, setSendingGlobalChat] = useState(false);
  const [inputChat, setInputChat] = useState('');
  const chatEndRef = useRef(null);
  const lastGlobalSentAtRef = useRef(0);

  useEffect(() => {
    const incomingChatUid = location.state?.openChatUserId;
    if (incomingChatUid) {
      setInitialChatUserId(incomingChatUid);
      navigate(location.pathname, { replace: true, state: null });
      return;
    }
    try {
      const params = new URLSearchParams(location.search);
      const queryUid = params.get('user');
      if (queryUid) {
        setInitialChatUserId(queryUid);
        navigate(location.pathname, { replace: true });
      }
    } catch {
      // Abaikan error parsing URL
    }
  }, [location.state, location.search, location.pathname, navigate]);

  useEffect(() => {
    const handleOpenChatFromNotif = (event) => {
      const peerUid = event?.detail?.peerUid;
      if (peerUid) {
        setInitialChatUserId(peerUid);
      }
    };
    window.addEventListener('qp-open-chat', handleOpenChatFromNotif);
    return () => window.removeEventListener('qp-open-chat', handleOpenChatFromNotif);
  }, []);

  // Sinkronisasi real-time obrolan global dari Firestore: globalChat/{uid}/pesan/{msgId}
  useEffect(() => {
    if (!currentUser?.uid) {
      setChatMessages([]);
      setLoadingGlobalChat(false);
      setGlobalChatPermissionDenied(false);
      return undefined;
    }

    setLoadingGlobalChat(true);
    setGlobalChatPermissionDenied(false);

    const unsubscribe = subscribeGlobalMessages(
      (messages) => {
        setChatMessages(messages);
        setGlobalChatPermissionDenied(false);
        setLoadingGlobalChat(false);
      },
      (err) => {
        if (err?.code === 'permission-denied') {
          setGlobalChatPermissionDenied(true);
          console.warn(
            'Akses globalChat belum diizinkan. Perbarui firestore.rules di Firebase Console.'
          );
        } else {
          console.error('Gagal memuat chat global:', err);
        }
        setLoadingGlobalChat(false);
      }
    );

    return () => unsubscribe();
  }, [currentUser?.uid]);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages]);

  // Pastikan bottom nav bar kembali tampil saat keluar dari halaman Chat
  useEffect(() => {
    return () => {
      if (setHideBottomNav) setHideBottomNav(false);
    };
  }, [setHideBottomNav]);

  const handleActiveRoomChange = useCallback(
    (isRoomOpen) => {
      if (setHideBottomNav) {
        setHideBottomNav(Boolean(isRoomOpen));
      }
    },
    [setHideBottomNav]
  );

  const handleSendChat = async (e) => {
    e?.preventDefault?.();
    if (!forumDiskusi) {
      toast.error('Chat Global sedang dinonaktifkan sementara oleh Admin.');
      return;
    }
    const cleaned = inputChat.trim();
    if (!cleaned || sendingGlobalChat) return;

    if (!currentUser?.uid) {
      toast.error('Kamu harus login terlebih dahulu untuk mengirim pesan!');
      return;
    }

    if (cleaned.length > CHAT_MAX_LENGTH) {
      toast.error(`Pesan maksimal ${CHAT_MAX_LENGTH} karakter.`);
      return;
    }

    const now = Date.now();
    if (now - lastGlobalSentAtRef.current < CHAT_COOLDOWN_MS) {
      return;
    }

    lastGlobalSentAtRef.current = now;
    setSendingGlobalChat(true);
    setInputChat('');

    try {
      await sendGlobalMessage(currentUser, cleaned);
    } catch (err) {
      setInputChat(cleaned);
      if (err?.code === 'permission-denied') {
        setGlobalChatPermissionDenied(true);
        toast.error('Aturan Firestore globalChat belum aktif. Perbarui rules di Firebase.');
      } else {
        console.error('Gagal mengirim pesan global:', err);
        toast.error(err?.message || 'Gagal mengirim pesan global.');
      }
    } finally {
      setSendingGlobalChat(false);
    }
  };

  return (
    <div className={styles.chatPageWrapper}>
      <ChatDashboardSection
        currentUser={currentUser}
        chatMessages={chatMessages}
        loadingGlobalChat={loadingGlobalChat}
        globalChatPermissionDenied={globalChatPermissionDenied}
        sendingGlobalChat={sendingGlobalChat}
        globalChatEnabled={forumDiskusi}
        inputChat={inputChat}
        setInputChat={setInputChat}
        chatEndRef={chatEndRef}
        handleSendChat={handleSendChat}
        onlineUserIds={onlineUserIds}
        initialChatUserId={initialChatUserId}
        onConsumeInitialChatUser={() => setInitialChatUserId(null)}
        reserveBottomDock
        onActiveRoomChange={handleActiveRoomChange}
      />
    </div>
  );
};

export default ChatPage;
