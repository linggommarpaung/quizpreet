// client/src/components/ui/ChatDashboardSection.jsx
// Hub obrolan bergaya WhatsApp: search bar + icon notifikasi (Pengikut / Mengikuti / Follback) -> tab Teman & Global.
// List Teman hanya menampilkan pengguna yang saling follow (mutual) menggunakan subkoleksi users/{uid}/followers & following.

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  collection,
  onSnapshot,
} from 'firebase/firestore';
import { toast } from 'react-hot-toast';
import {
  FaArrowLeft,
  FaPaperPlane,
  FaMagnifyingGlass,
  FaBell,
  FaCircleUser,
  FaEarthAsia,
  FaUserGroup,
  FaUserPlus,
  FaUserCheck,
  FaUserMinus,
  FaMessage,
  FaCheck,
  FaCheckDouble,
  FaXmark,
  FaSpinner,
} from 'react-icons/fa6';
import { db } from '../../config/firebaseConfig';
import { useSocket } from '../../contexts/SocketContext';
import { showSystemNotification } from '../../utils/notifications';
import UsernameDisplay from './UsernameDisplay';
import {
  followUser,
  unfollowUser,
  getTimestampMillis,
  formatFollowTimestamp,
} from '../../services/followService';
import {
  CHAT_COOLDOWN_MS,
  CHAT_MAX_LENGTH,
  getSafeAvatarUrl,
  subscribePrivateMessages,
  sendPrivateMessage,
  markPrivateMessagesRead,
  markPrivateInboxRead,
} from '../../services/chatService';
import { isUserPresenceOnline } from '../../utils/presence';
import UserQuickCardModal, { ConfirmUnfollowModal } from './UserQuickCardModal';
import styles from './ChatDashboardSection.module.css';

const formatChatTime = (ts) => {
  if (!ts) return '';
  const date = typeof ts === 'number' ? new Date(ts) : new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
};

const formatInboxTimestamp = (ms) => {
  if (!ms || !Number.isFinite(ms)) return '';
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const isSameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();
  if (isSameDay) {
    return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();
  if (isYesterday) return 'Kemarin';
  return date.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit' });
};

const ChatDashboardSection = ({
  currentUser,
  chatMessages = [],
  loadingGlobalChat = false,
  globalChatPermissionDenied = false,
  sendingGlobalChat = false,
  handleSendChat,
  inputChat,
  setInputChat,
  chatEndRef,
  onlineUserIds = [],
  initialChatUserId = null,
  onConsumeInitialChatUser,
  reserveBottomDock = false,
  onActiveRoomChange,
}) => {
  const navigate = useNavigate();
  const {
    unreadPerUser = {},
    inboxByUser = {},
    typingByUser = {},
    emitTypingStart,
    emitTypingStop,
    setActiveChatRoomUid,
    notificationPermission,
    requestNotificationPermission,
  } = useSocket() || {};

  // Tab default: 'teman' (personal chat mutual follow), tab sebelahnya: 'global'
  const [chatSubTab, setChatSubTab] = useState('teman');
  const [searchQuery, setSearchQuery] = useState('');
  const [allUsers, setAllUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [followBusyId, setFollowBusyId] = useState(null);
  const [presenceNow, setPresenceNow] = useState(() => Date.now());

  // State real-time dari subkoleksi Firestore users/{uid}/followers & following
  const [followersList, setFollowersList] = useState([]);
  const [followingList, setFollowingList] = useState([]);
  const [loadingFollows, setLoadingFollows] = useState(true);
  const [followPermissionDenied, setFollowPermissionDenied] = useState(false);

  // Modal notifikasi (ikon lonceng di sebelah kanan search bar)
  const [showNotifModal, setShowNotifModal] = useState(false);
  const [notifTab, setNotifTab] = useState('followers'); // 'followers' | 'following'

  // State room chat personal yang sedang dibuka
  const [activePersonalRoom, setActivePersonalRoom] = useState(null);
  const [personalMessages, setPersonalMessages] = useState([]);
  const [loadingPersonalChat, setLoadingPersonalChat] = useState(false);
  const [personalChatPermissionDenied, setPersonalChatPermissionDenied] = useState(false);
  const [sendingPersonalChat, setSendingPersonalChat] = useState(false);
  const [inputPersonalChat, setInputPersonalChat] = useState('');
  const personalChatEndRef = useRef(null);
  const lastPersonalSentAtRef = useRef(0);
  const typingStopTimerRef = useRef(null);
  const lastTypingEmitAtRef = useRef(0);

  // Modal preview foto profil, kartu detail ringkas & konfirmasi unfollow mutual
  const [previewPhotoUser, setPreviewPhotoUser] = useState(null);
  const [quickCardUser, setQuickCardUser] = useState(null);
  const [confirmUnfollowState, setConfirmUnfollowState] = useState(null);

  // Sembunyikan navigasi bawah saat berada di tab Global atau di dalam ruang chat pribadi
  useEffect(() => {
    if (onActiveRoomChange) {
      onActiveRoomChange(Boolean(activePersonalRoom) || chatSubTab === 'global');
    }
  }, [activePersonalRoom, chatSubTab, onActiveRoomChange]);

  // Bersihkan timer & status mengetik saat keluar dari room chat pribadi
  useEffect(() => {
    const roomId = activePersonalRoom?.id;
    return () => {
      if (typingStopTimerRef.current) {
        window.clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      if (roomId) {
        emitTypingStop?.(roomId);
      }
    };
  }, [activePersonalRoom?.id, emitTypingStop]);

  // Sinkronisasi real-time daftar pengguna & status online/offline tanpa reload halaman
  useEffect(() => {
    setLoadingUsers(true);
    const unsubscribe = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        const usersList = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((u) => u.id !== currentUser?.uid);
        setAllUsers(usersList);
        setLoadingUsers(false);
      },
      (err) => {
        console.error('Gagal memuat daftar pengguna:', err);
        toast.error('Gagal memuat daftar pengguna.');
        setLoadingUsers(false);
      }
    );

    return () => unsubscribe();
  }, [currentUser?.uid]);

  // Perbarui evaluasi lastSeen secara berkala agar status stale otomatis berubah ke Offline
  useEffect(() => {
    const timerId = window.setInterval(() => {
      setPresenceNow(Date.now());
    }, 15_000);
    return () => window.clearInterval(timerId);
  }, []);

  // Sinkronisasi real-time subkoleksi followers & following milik pengguna saat ini
  useEffect(() => {
    if (!currentUser?.uid) {
      setFollowersList([]);
      setFollowingList([]);
      setLoadingFollows(false);
      return undefined;
    }

    setLoadingFollows(true);
    setFollowPermissionDenied(false);
    let followersLoaded = false;
    let followingLoaded = false;
    let followersDenied = false;
    let followingDenied = false;

    const markLoadedIfReady = () => {
      if (followersLoaded && followingLoaded) setLoadingFollows(false);
    };

    const followersRef = collection(db, 'users', currentUser.uid, 'followers');
    const followingRef = collection(db, 'users', currentUser.uid, 'following');

    const unsubFollowers = onSnapshot(
      followersRef,
      (snap) => {
        const rows = snap.docs
          .map((d) => {
            const data = d.data() || {};
            return {
              uid: data.uid || d.id,
              followedAt: data.followedAt || null,
            };
          })
          .sort((a, b) => getTimestampMillis(b.followedAt) - getTimestampMillis(a.followedAt));
        setFollowersList(rows);
        followersDenied = false;
        setFollowPermissionDenied(followingDenied);
        followersLoaded = true;
        markLoadedIfReady();
      },
      (err) => {
        if (err?.code === 'permission-denied') {
          followersDenied = true;
          setFollowPermissionDenied(true);
          console.warn('Akses subkoleksi pengikut belum diizinkan. Deploy ulang firestore.rules untuk mengaktifkan fitur follow.');
        } else {
          console.error('Gagal memuat data pengikut:', err);
        }
        followersLoaded = true;
        markLoadedIfReady();
      }
    );

    const unsubFollowing = onSnapshot(
      followingRef,
      (snap) => {
        const rows = snap.docs
          .map((d) => {
            const data = d.data() || {};
            return {
              uid: data.uid || d.id,
              followedAt: data.followedAt || null,
            };
          })
          .sort((a, b) => getTimestampMillis(b.followedAt) - getTimestampMillis(a.followedAt));
        setFollowingList(rows);
        followingDenied = false;
        setFollowPermissionDenied(followersDenied);
        followingLoaded = true;
        markLoadedIfReady();
      },
      (err) => {
        if (err?.code === 'permission-denied') {
          followingDenied = true;
          setFollowPermissionDenied(true);
          console.warn('Akses subkoleksi mengikuti belum diizinkan. Deploy ulang firestore.rules untuk mengaktifkan fitur follow.');
        } else {
          console.error('Gagal memuat data mengikuti:', err);
        }
        followingLoaded = true;
        markLoadedIfReady();
      }
    );

    return () => {
      unsubFollowers();
      unsubFollowing();
    };
  }, [currentUser?.uid]);

  // Tutup modal notifikasi dengan tombol Escape
  useEffect(() => {
    if (!showNotifModal) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setShowNotifModal(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showNotifModal]);

  // Beri tahu SocketContext room chat mana yang sedang dilihat agar tidak bunyi dobel
  useEffect(() => {
    setActiveChatRoomUid?.(activePersonalRoom?.id || null);
    return () => setActiveChatRoomUid?.(null);
  }, [activePersonalRoom?.id, setActiveChatRoomUid]);

  // Reset unreadCount pada ringkasan inbox saat ruang obrolan sedang dibuka
  useEffect(() => {
    const roomId = activePersonalRoom?.id;
    if (!currentUser?.uid || !roomId) return;
    if ((unreadPerUser[roomId] || 0) > 0) {
      markPrivateInboxRead(currentUser.uid, roomId).catch(() => {});
    }
  }, [activePersonalRoom?.id, currentUser?.uid, unreadPerUser]);

  // Sinkronisasi real-time pesan pribadi dari Firestore: privatChat/dichat/{pairId}/{msgId}
  useEffect(() => {
    if (!activePersonalRoom?.id || !currentUser?.uid) {
      setPersonalMessages([]);
      setLoadingPersonalChat(false);
      setPersonalChatPermissionDenied(false);
      return undefined;
    }

    setLoadingPersonalChat(true);
    setPersonalChatPermissionDenied(false);

    const unsubscribe = subscribePrivateMessages(
      currentUser.uid,
      activePersonalRoom.id,
      (messages) => {
        setPersonalMessages(messages);
        setPersonalChatPermissionDenied(false);
        setLoadingPersonalChat(false);
        markPrivateMessagesRead(currentUser.uid, activePersonalRoom.id, messages).catch(() => {});
        markPrivateInboxRead(currentUser.uid, activePersonalRoom.id).catch(() => {});
        window.setTimeout(() => {
          personalChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 60);
      },
      (err) => {
        if (err?.code === 'permission-denied') {
          setPersonalChatPermissionDenied(true);
          console.warn(
            'Akses privatChat belum diizinkan. Perbarui firestore.rules di Firebase Console.'
          );
        } else {
          console.error('Gagal memuat pesan pribadi:', err);
        }
        setLoadingPersonalChat(false);
      }
    );

    return () => unsubscribe();
  }, [activePersonalRoom?.id, currentUser?.uid]);

  const usersById = useMemo(() => {
    const map = new Map();
    allUsers.forEach((u) => map.set(u.id, u));
    return map;
  }, [allUsers]);

  const followerIdSet = useMemo(
    () => new Set(followersList.map((r) => r.uid)),
    [followersList]
  );

  const followingIdSet = useMemo(
    () => new Set(followingList.map((r) => r.uid)),
    [followingList]
  );

  // Teman = hanya pengguna yang saling follow (mutual)
  const mutualFriendIdSet = useMemo(() => {
    const set = new Set();
    followingList.forEach((r) => {
      if (followerIdSet.has(r.uid)) set.add(r.uid);
    });
    return set;
  }, [followingList, followerIdSet]);

  const mutualFriendIds = useMemo(() => Array.from(mutualFriendIdSet), [mutualFriendIdSet]);

  // Buka ruang chat pribadi otomatis bila diarahkan dari halaman Profil atau Leaderboard
  useEffect(() => {
    if (!initialChatUserId || loadingUsers || loadingFollows) return;
    if (mutualFriendIdSet.has(initialChatUserId)) {
      const target = usersById.get(initialChatUserId);
      if (target) {
        setChatSubTab('teman');
        setActivePersonalRoom(target);
      }
    }
    onConsumeInitialChatUser?.();
  }, [
    initialChatUserId,
    loadingUsers,
    loadingFollows,
    mutualFriendIdSet,
    usersById,
    onConsumeInitialChatUser,
  ]);

  // Jumlah pengikut yang belum di-follback (untuk badge ikon notifikasi)
  const pendingFollowBackCount = useMemo(
    () => followersList.filter((r) => !followingIdSet.has(r.uid)).length,
    [followersList, followingIdSet]
  );

  // Follow / Follback pengguna lain secara atomik di Firestore
  const handleFollowAction = async (e, targetUid, label = 'pengguna', isFollback = false) => {
    e?.stopPropagation?.();
    if (!currentUser?.uid || !targetUid || targetUid === currentUser.uid) return;

    setFollowBusyId(targetUid);
    try {
      await followUser(currentUser.uid, targetUid);
      toast.success(
        isFollback
          ? `Berhasil follback ${label}! Sekarang kalian berteman.`
          : `Berhasil mengikuti ${label}.`
      );
    } catch (err) {
      console.error('Gagal mengikuti pengguna:', err);
      toast.error('Gagal mengikuti pengguna. Pastikan aturan Firestore terbaru sudah di-deploy.');
    } finally {
      setFollowBusyId(null);
    }
  };

  // Eksekusi unfollow secara atomik di Firestore
  const executeUnfollow = async (targetUid, label = 'pengguna', closeRoomAfter = false) => {
    if (!currentUser?.uid || !targetUid || targetUid === currentUser.uid) return;

    setFollowBusyId(targetUid);
    try {
      await unfollowUser(currentUser.uid, targetUid);
      toast.success(`Berhenti mengikuti ${label}.`);
      setConfirmUnfollowState(null);
      if (closeRoomAfter) setActivePersonalRoom(null);
    } catch (err) {
      console.error('Gagal berhenti mengikuti pengguna:', err);
      toast.error('Gagal memperbarui status mengikuti.');
    } finally {
      setFollowBusyId(null);
    }
  };

  // Minta konfirmasi jika sudah saling follow (mutual), langsung unfollow jika belum mutual
  const requestUnfollowAction = (e, targetUserObj, closeRoomAfter = false) => {
    e?.stopPropagation?.();
    const targetUid = targetUserObj?.id || targetUserObj?.uid;
    if (!currentUser?.uid || !targetUid || targetUid === currentUser.uid) return;
    const label = targetUserObj?.username || targetUserObj?.name || 'pengguna';

    if (mutualFriendIdSet.has(targetUid)) {
      setConfirmUnfollowState({ user: targetUserObj, label, closeRoomAfter });
      return;
    }

    executeUnfollow(targetUid, label, closeRoomAfter);
  };

  const handleToggleFollowFromCard = (targetUser) => {
    if (!targetUser?.id) return;
    const isFollowing = followingIdSet.has(targetUser.id);
    const isFollower = followerIdSet.has(targetUser.id);
    const label = targetUser.username || targetUser.name || 'pengguna';
    if (isFollowing) {
      requestUnfollowAction(null, targetUser, false);
    } else {
      handleFollowAction(null, targetUser.id, label, isFollower);
    }
  };

  const handleViewProfileFromCard = (targetUser) => {
    if (!targetUser?.id) return;
    setQuickCardUser(null);
    navigate(`/profile/${targetUser.id}`, {
      state: { backTo: '/chat' },
    });
  };

  const handleOpenChatFromCard = (targetUser) => {
    if (!targetUser?.id || !mutualFriendIdSet.has(targetUser.id)) return;
    setQuickCardUser(null);
    setChatSubTab('teman');
    setActivePersonalRoom(targetUser);
  };

  const handleSendPersonalChat = async (e) => {
    e.preventDefault();
    const messageText = inputPersonalChat.trim();
    if (!messageText || !activePersonalRoom?.id || !currentUser?.uid || sendingPersonalChat) return;

    if (typingStopTimerRef.current) {
      window.clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    emitTypingStop?.(activePersonalRoom.id);

    if (messageText.length > CHAT_MAX_LENGTH) {
      toast.error(`Pesan maksimal ${CHAT_MAX_LENGTH} karakter.`);
      return;
    }

    const now = Date.now();
    if (now - lastPersonalSentAtRef.current < CHAT_COOLDOWN_MS) {
      return;
    }

    lastPersonalSentAtRef.current = now;
    setSendingPersonalChat(true);
    setInputPersonalChat('');

    try {
      await sendPrivateMessage(
        currentUser.uid,
        activePersonalRoom.id,
        messageText,
        currentUser.name || currentUser.username || 'Teman'
      );
      window.setTimeout(() => {
        personalChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 50);
    } catch (err) {
      setInputPersonalChat(messageText);
      if (err?.code === 'permission-denied') {
        setPersonalChatPermissionDenied(true);
        toast.error('Tidak dapat mengirim pesan. Pastikan saling follow dan rules terbaru aktif.');
      } else {
        console.error('Gagal mengirim pesan pribadi:', err);
        toast.error(err?.message || 'Gagal mengirim pesan pribadi.');
      }
    } finally {
      setSendingPersonalChat(false);
    }
  };

  const trimmedQuery = searchQuery.trim().toLowerCase();

  // Pisahkan teman (mutual follow) & pengguna lain sesuai filter pencarian (tanpa mencocokkan email demi privasi)
  const { friendUsers, otherMatchingUsers } = useMemo(() => {
    const matchesSearch = (user) => {
      if (!trimmedQuery) return true;
      const name = String(user.name || '').toLowerCase();
      const username = String(user.username || '').toLowerCase();
      return name.includes(trimmedQuery) || username.includes(trimmedQuery);
    };

    const sortContacts = (list) =>
      [...list].sort((a, b) => {
        const timeA = inboxByUser[a.id]?.lastMessageAtMs || 0;
        const timeB = inboxByUser[b.id]?.lastMessageAtMs || 0;
        if (timeB !== timeA) return timeB - timeA;
        const unreadDiff = (unreadPerUser[b.id] || 0) - (unreadPerUser[a.id] || 0);
        if (unreadDiff !== 0) return unreadDiff;
        const onlineDiff =
          Number(isUserPresenceOnline(b, onlineUserIds, presenceNow)) -
          Number(isUserPresenceOnline(a, onlineUserIds, presenceNow));
        if (onlineDiff !== 0) return onlineDiff;
        return String(a.name || a.username || '').localeCompare(
          String(b.name || b.username || '')
        );
      });

    const friends = [];
    const others = [];
    allUsers.forEach((user) => {
      if (!matchesSearch(user)) return;
      if (mutualFriendIdSet.has(user.id)) friends.push(user);
      else if (trimmedQuery) others.push(user);
    });

    return {
      friendUsers: sortContacts(friends),
      otherMatchingUsers: sortContacts(others),
    };
  }, [
    allUsers,
    mutualFriendIdSet,
    trimmedQuery,
    inboxByUser,
    unreadPerUser,
    onlineUserIds,
    presenceNow,
  ]);

  const filteredGlobalMessages = useMemo(() => {
    if (!trimmedQuery) return chatMessages;
    return chatMessages.filter((msg) => {
      const text = String(msg.pesan || msg.text || '').toLowerCase();
      const sender = String(msg.username || msg.name || '').toLowerCase();
      return text.includes(trimmedQuery) || sender.includes(trimmedQuery);
    });
  }, [chatMessages, trimmedQuery]);

  const renderMessageStatus = (msg) => {
    if (msg.uid !== currentUser?.uid) return null;
    const liveRoomUser = activePersonalRoom
      ? usersById.get(activePersonalRoom.id) || activePersonalRoom
      : null;
    const isRecipientOnline = isUserPresenceOnline(liveRoomUser, onlineUserIds, presenceNow);
    if (msg.status === 'read') {
      return <FaCheckDouble className={`${styles.tickIcon} ${styles.tickRead}`} aria-hidden="true" />;
    }
    if (isRecipientOnline) {
      return <FaCheckDouble className={`${styles.tickIcon} ${styles.tickDelivered}`} aria-hidden="true" />;
    }
    return <FaCheck className={`${styles.tickIcon} ${styles.tickSent}`} aria-hidden="true" />;
  };

  const totalFriendUnread = useMemo(
    () =>
      mutualFriendIds.reduce((sum, uid) => sum + (Number(unreadPerUser[uid]) || 0), 0),
    [mutualFriendIds, unreadPerUser]
  );

  const liveActivePersonalRoom = activePersonalRoom
    ? usersById.get(activePersonalRoom.id) || activePersonalRoom
    : null;

  const isActiveRoomOnline = Boolean(
    liveActivePersonalRoom &&
      isUserPresenceOnline(liveActivePersonalRoom, onlineUserIds, presenceNow)
  );
  const isActiveRoomTyping = Boolean(
    activePersonalRoom?.id && typingByUser[activePersonalRoom.id]
  );

  // Scroll halus saat teman mulai mengetik di chat pribadi
  useEffect(() => {
    if (isActiveRoomTyping) {
      personalChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isActiveRoomTyping]);

  const handlePersonalInputChange = (e) => {
    const val = e.target.value;
    setInputPersonalChat(val);

    const peerUid = activePersonalRoom?.id;
    if (!peerUid) return;

    if (!val.trim()) {
      if (typingStopTimerRef.current) {
        window.clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      emitTypingStop?.(peerUid);
      return;
    }

    const now = Date.now();
    if (now - lastTypingEmitAtRef.current >= 1400) {
      lastTypingEmitAtRef.current = now;
      emitTypingStart?.(peerUid);
    }

    if (typingStopTimerRef.current) {
      window.clearTimeout(typingStopTimerRef.current);
    }
    typingStopTimerRef.current = window.setTimeout(() => {
      emitTypingStop?.(peerUid);
      typingStopTimerRef.current = null;
    }, 2000);
  };

  const resolveUserProfile = (uid) => {
    const found = usersById.get(uid);
    if (found) return found;
    return {
      id: uid,
      name: 'Pengguna QuizPride',
      username: uid.slice(0, 6),
      photoURL: '',
    };
  };

  const renderContactRow = (user, isMutualFriendRow) => {
    const isOnline = isUserPresenceOnline(user, onlineUserIds, presenceNow);
    const inboxEntry = inboxByUser[user.id];
    const lastMessage = inboxEntry?.lastMessage || '';
    const lastMessageAtMs = inboxEntry?.lastMessageAtMs || 0;
    const isLastFromSelf = inboxEntry?.lastSenderUid === currentUser?.uid;
    const userUnreadCount = unreadPerUser[user.id] || 0;
    const isBusy = followBusyId === user.id;
    const isFollower = followerIdSet.has(user.id);
    const isFollowing = followingIdSet.has(user.id);
    const label = user.username || user.name || 'Pengguna';

    // Saat sedang mencari atau bukan teman mutual, klik baris/nama menampilkan pop-up detail card;
    // saat tidak mencari di tab Teman, klik baris langsung masuk ke obrolan pribadi.
    const opensQuickCard = Boolean(trimmedQuery) || !isMutualFriendRow;
    const handleRowActivate = () => {
      if (opensQuickCard) setQuickCardUser(user);
      else setActivePersonalRoom(user);
    };

    return (
      <div
        key={user.id}
        className={styles.contactRow}
        role="button"
        tabIndex={0}
        onClick={handleRowActivate}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleRowActivate();
          }
        }}
      >
        <div className={styles.avatarWrap}>
          <button
            type="button"
            className={styles.avatarBtn}
            onClick={(e) => {
              e.stopPropagation();
              if (getSafeAvatarUrl(user.photoURL)) setPreviewPhotoUser(user);
            }}
            aria-label={`Lihat foto ${label}`}
          >
            {getSafeAvatarUrl(user.photoURL) ? (
              <img
                src={getSafeAvatarUrl(user.photoURL)}
                alt={user.name || user.username || 'Avatar'}
              />
            ) : (
              <FaCircleUser size={40} aria-hidden="true" />
            )}
          </button>
          {isMutualFriendRow && (
            <span
              className={`${styles.onlineDot} ${isOnline ? styles.dotOnline : styles.dotOffline}`}
            />
          )}
        </div>

        <div className={styles.contactInfo}>
          <div className={styles.contactNameLine}>
            <span className={styles.contactName}>
              {user.name || user.username || 'Siswa QuizPride'}
            </span>
          </div>
          {isMutualFriendRow && typingByUser[user.id] ? (
            <span className={styles.contactTypingText}>
              Sedang mengetik
              <span className={styles.typingDotsInline} aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            </span>
          ) : isMutualFriendRow && lastMessage ? (
            <span
              className={`${styles.contactLastMsg} ${
                userUnreadCount > 0 ? styles.contactLastMsgUnread : ''
              }`}
              title={lastMessage}
            >
              {isLastFromSelf ? `Kamu: ${lastMessage}` : lastMessage}
            </span>
          ) : (
            <span className={styles.contactSub}>
              <UsernameDisplay text={user.username || 'pelajar'} prefix="@" maxWidth="135px" />
              {isMutualFriendRow
                ? ` · ${isOnline ? 'Online' : 'Offline'}`
                : isFollower && !isFollowing
                  ? ' · Mengikuti Anda'
                  : isFollowing && !isFollower
                    ? ' · Menunggu follback'
                    : ''}
            </span>
          )}
        </div>

        <div className={styles.contactRight}>
          {isMutualFriendRow ? (
            <div className={styles.contactMetaCol}>
              {lastMessageAtMs > 0 && (
                <span
                  className={`${styles.contactTime} ${
                    userUnreadCount > 0 ? styles.contactTimeUnread : ''
                  }`}
                >
                  {formatInboxTimestamp(lastMessageAtMs)}
                </span>
              )}
              {userUnreadCount > 0 && (
                <span className={styles.unreadBadge}>
                  {userUnreadCount > 99 ? '99+' : userUnreadCount}
                </span>
              )}
            </div>
          ) : isFollower && !isFollowing ? (
            <button
              type="button"
              className={styles.follbackBtn}
              disabled={isBusy}
              onClick={(e) => handleFollowAction(e, user.id, label, true)}
            >
              <FaUserCheck size={12} aria-hidden="true" />
              <span>{isBusy ? '...' : 'Follback'}</span>
            </button>
          ) : isFollowing ? (
            <button
              type="button"
              className={styles.followingBtn}
              disabled={isBusy}
              onClick={(e) => requestUnfollowAction(e, user, false)}
            >
              <span>{isBusy ? '...' : 'Mengikuti'}</span>
            </button>
          ) : (
            <button
              type="button"
              className={styles.addFriendBtn}
              disabled={isBusy}
              onClick={(e) => handleFollowAction(e, user.id, label, false)}
            >
              <FaUserPlus size={12} aria-hidden="true" />
              <span>{isBusy ? '...' : 'Ikuti'}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderNotifContent = () => {
    if (loadingFollows || loadingUsers) {
      return (
        <div className={styles.notifEmpty}>
          <FaSpinner className={styles.spinAnim} aria-hidden="true" />
          <p>Memuat aktivitas follow...</p>
        </div>
      );
    }

    if (followPermissionDenied) {
      return (
        <div className={styles.notifEmpty}>
          <FaBell className={styles.emptyIcon} aria-hidden="true" />
          <h4>Aturan Database Belum Aktif</h4>
          <p>
            Deploy ulang file firestore.rules ke proyek Firebase Anda agar data pengikut, mengikuti, dan tombol follback dapat digunakan.
          </p>
        </div>
      );
    }

    if (notifTab === 'followers') {
      if (followersList.length === 0) {
        return (
          <div className={styles.notifEmpty}>
            <FaUserGroup className={styles.emptyIcon} aria-hidden="true" />
            <h4>Belum Ada Pengikut</h4>
            <p>Saat pengguna lain mulai mengikuti Anda, notifikasinya akan muncul di sini.</p>
          </div>
        );
      }

      return followersList.map((row) => {
        const user = resolveUserProfile(row.uid);
        const label = user.username || user.name || 'Pengguna';
        const isMutual = followingIdSet.has(row.uid);
        const isBusy = followBusyId === row.uid;

        return (
          <div key={row.uid} className={styles.notifRow}>
            <div className={styles.notifAvatar}>
              {getSafeAvatarUrl(user.photoURL) ? (
                <img
                  src={getSafeAvatarUrl(user.photoURL)}
                  alt={user.name || user.username || 'Avatar'}
                />
              ) : (
                <FaCircleUser size={38} aria-hidden="true" />
              )}
            </div>
            <div className={styles.notifInfo}>
              <strong className={styles.notifName}>
                {user.name || user.username || 'Pengguna QuizPride'}
              </strong>
              <span className={styles.notifSub}>
                <UsernameDisplay text={user.username || 'pelajar'} prefix="@" maxWidth="135px" />
              </span>
              <span className={styles.notifTime}>
                Mengikuti · {formatFollowTimestamp(row.followedAt)}
              </span>
            </div>
            <div className={styles.notifAction}>
              {isMutual ? (
                <span className={styles.mutualTag}>Saling Follow</span>
              ) : (
                <button
                  type="button"
                  className={styles.follbackBtn}
                  disabled={isBusy}
                  onClick={(e) => handleFollowAction(e, row.uid, label, true)}
                >
                  <FaUserCheck size={12} aria-hidden="true" />
                  <span>{isBusy ? '...' : 'Follback'}</span>
                </button>
              )}
            </div>
          </div>
        );
      });
    }

    if (followingList.length === 0) {
      return (
        <div className={styles.notifEmpty}>
          <FaUserPlus className={styles.emptyIcon} aria-hidden="true" />
          <h4>Belum Mengikuti Siapa Pun</h4>
          <p>Cari pengguna di kolom pencarian chat untuk mulai mengikuti.</p>
        </div>
      );
    }

    return followingList.map((row) => {
      const user = resolveUserProfile(row.uid);
      const isMutual = followerIdSet.has(row.uid);
      const isBusy = followBusyId === row.uid;

      return (
        <div key={row.uid} className={styles.notifRow}>
          <div className={styles.notifAvatar}>
            {getSafeAvatarUrl(user.photoURL) ? (
              <img
                src={getSafeAvatarUrl(user.photoURL)}
                alt={user.name || user.username || 'Avatar'}
              />
            ) : (
              <FaCircleUser size={38} aria-hidden="true" />
            )}
          </div>
          <div className={styles.notifInfo}>
            <strong className={styles.notifName}>
              {user.name || user.username || 'Pengguna QuizPride'}
            </strong>
            <span className={styles.notifSub}>
              <UsernameDisplay text={user.username || 'pelajar'} prefix="@" maxWidth="125px" />
              {` · ${isMutual ? 'Saling Follow' : 'Menunggu follback'}`}
            </span>
            <span className={styles.notifTime}>
              Diikuti · {formatFollowTimestamp(row.followedAt)}
            </span>
          </div>
          <div className={styles.notifAction}>
            <button
              type="button"
              className={styles.followingBtn}
              disabled={isBusy}
              onClick={(e) => requestUnfollowAction(e, user, false)}
            >
              <span>{isBusy ? '...' : 'Batal'}</span>
            </button>
          </div>
        </div>
      );
    });
  };

  return (
    <div
      className={`${styles.chatShell} ${
        activePersonalRoom ? styles.chatShellFullscreen : styles.chatShellInline
      }`}
    >
      {/* Modal preview foto profil */}
      {previewPhotoUser && (
        <div
          className={styles.photoOverlay}
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewPhotoUser(null)}
        >
          <div className={styles.photoCard} onClick={(e) => e.stopPropagation()}>
            <header className={styles.photoHeader}>
              <h4>{previewPhotoUser.name || previewPhotoUser.username || 'Profil Pengguna'}</h4>
              <button
                type="button"
                className={styles.iconCircleBtn}
                onClick={() => setPreviewPhotoUser(null)}
                aria-label="Tutup foto"
              >
                <FaXmark aria-hidden="true" />
              </button>
            </header>
            <div className={styles.photoBody}>
              <img src={getSafeAvatarUrl(previewPhotoUser.photoURL)} alt="Foto profil" />
            </div>
          </div>
        </div>
      )}

      {/* Modal notifikasi Pengikut & Mengikuti (Follback) */}
      {showNotifModal && (
        <div
          className={styles.photoOverlay}
          role="dialog"
          aria-modal="true"
          aria-label="Notifikasi pengikut dan mengikuti"
          onClick={() => setShowNotifModal(false)}
        >
          <div className={styles.notifModalCard} onClick={(e) => e.stopPropagation()}>
            <header className={styles.notifHeader}>
              <h4>Notifikasi</h4>
              <button
                type="button"
                className={styles.iconCircleBtn}
                onClick={() => setShowNotifModal(false)}
                aria-label="Tutup notifikasi"
              >
                <FaXmark aria-hidden="true" />
              </button>
            </header>

            <div className={styles.notifTabs} role="tablist" aria-label="Kategori notifikasi">
              <button
                type="button"
                role="tab"
                aria-selected={notifTab === 'followers'}
                className={`${styles.notifTabBtn} ${
                  notifTab === 'followers' ? styles.notifTabActive : ''
                }`}
                onClick={() => setNotifTab('followers')}
              >
                <span>Pengikut ({followersList.length})</span>
                {pendingFollowBackCount > 0 && (
                  <span className={styles.tabCountBadge}>{pendingFollowBackCount}</span>
                )}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={notifTab === 'following'}
                className={`${styles.notifTabBtn} ${
                  notifTab === 'following' ? styles.notifTabActive : ''
                }`}
                onClick={() => setNotifTab('following')}
              >
                <span>Mengikuti ({followingList.length})</span>
              </button>
            </div>

            <div className={styles.notifListScroll}>{renderNotifContent()}</div>
          </div>
        </div>
      )}

      {/* HEADER ATAS (Hanya saat ruang chat personal dibuka) */}
      {activePersonalRoom && (
        <header className={styles.topHeader}>
          <button
            type="button"
            className={styles.headerBackBtn}
            onClick={() => setActivePersonalRoom(null)}
            aria-label="Kembali ke daftar teman"
          >
            <FaArrowLeft size={16} aria-hidden="true" />
          </button>

          <div className={styles.headerUserMeta}>
            <div className={styles.headerMiniAvatar}>
              {getSafeAvatarUrl(activePersonalRoom.photoURL) ? (
                <img
                  src={getSafeAvatarUrl(activePersonalRoom.photoURL)}
                  alt={activePersonalRoom.name || activePersonalRoom.username || 'Avatar'}
                />
              ) : (
                <FaCircleUser size={34} aria-hidden="true" />
              )}
            </div>
            <div className={styles.headerTitles}>
              <h3 className={styles.headerTitle}>
                {activePersonalRoom.name || activePersonalRoom.username || 'Siswa'}
              </h3>
              <p className={styles.headerSub}>
                {isActiveRoomTyping ? (
                  <span className={styles.headerTypingText}>
                    Sedang mengetik
                    <span className={styles.typingDotsInline} aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </span>
                  </span>
                ) : (
                  <>
                    <span
                      className={`${styles.inlineStatusDot} ${
                        isActiveRoomOnline ? styles.dotOnline : styles.dotOffline
                      }`}
                    />
                    <span>{isActiveRoomOnline ? 'Online' : 'Offline'}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            className={styles.friendToggleBtn}
            disabled={followBusyId === activePersonalRoom.id}
            onClick={(e) => requestUnfollowAction(e, activePersonalRoom, true)}
            title="Berhenti mengikuti"
            aria-label="Berhenti mengikuti"
          >
            <FaUserMinus size={14} aria-hidden="true" />
          </button>
        </header>
      )}

      {/* SEARCH BAR (dipendekkan) + IKON NOTIFIKASI + TAB TEMAN & GLOBAL */}
      {!activePersonalRoom && (
        <div className={styles.topControls}>
          <div className={styles.searchRow}>
            <div className={styles.searchWrap}>
              <FaMagnifyingGlass className={styles.searchIcon} size={14} aria-hidden="true" />
              <input
                type="text"
                inputMode="search"
                enterKeyHint="search"
                className={styles.searchInput}
                placeholder={
                  chatSubTab === 'teman'
                    ? 'Cari teman atau ikuti pengguna...'
                    : 'Cari pesan di obrolan global...'
                }
                aria-label={
                  chatSubTab === 'teman'
                    ? 'Cari teman atau pengguna'
                    : 'Cari pesan di obrolan global'
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className={styles.searchClearBtn}
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                >
                  <FaXmark size={13} aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="button"
              className={styles.notifIconBtn}
              onClick={() => setShowNotifModal(true)}
              aria-label="Notifikasi pengikut dan mengikuti"
              title="Pengikut & Mengikuti"
            >
              <FaBell size={16} aria-hidden="true" />
              {pendingFollowBackCount > 0 && (
                <span className={styles.notifBadge}>
                  {pendingFollowBackCount > 99 ? '99+' : pendingFollowBackCount}
                </span>
              )}
            </button>
          </div>

          {notificationPermission === 'default' && (
            <button
              type="button"
              className={styles.enableNotifBanner}
              onClick={async () => {
                const res = await requestNotificationPermission?.();
                if (res === 'granted') {
                  toast.success('Notifikasi bar aktif.');
                  showSystemNotification({
                    title: 'Notifikasi QuizPride Aktif',
                    body: 'Pesan baru akan muncul langsung di notification bar kamu.',
                    tag: 'qp-notif-ready',
                  });
                } else if (res === 'denied') {
                  toast.error('Izin notifikasi ditolak. Aktifkan di pengaturan situs browser.');
                }
              }}
            >
              <FaBell size={12} aria-hidden="true" />
              <span>Aktifkan notifikasi bar agar pesan baru muncul di layar</span>
            </button>
          )}
          {notificationPermission === 'denied' && (
            <div className={styles.notifBlockedHint}>
              <FaBell size={11} aria-hidden="true" />
              <span>Notifikasi bar diblokir browser — izinkan di Pengaturan Situs agar muncul.</span>
            </div>
          )}

          <div className={styles.waTabRow} role="tablist" aria-label="Pilih ruang obrolan">
            <button
              type="button"
              role="tab"
              aria-selected={chatSubTab === 'teman'}
              className={`${styles.waTabBtn} ${chatSubTab === 'teman' ? styles.waTabActive : ''}`}
              onClick={() => setChatSubTab('teman')}
            >
              <FaUserGroup size={14} aria-hidden="true" />
              <span>Teman</span>
              {totalFriendUnread > 0 && (
                <span className={styles.tabCountBadge}>
                  {totalFriendUnread > 99 ? '99+' : totalFriendUnread}
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={chatSubTab === 'global'}
              className={`${styles.waTabBtn} ${chatSubTab === 'global' ? styles.waTabActive : ''}`}
              onClick={() => setChatSubTab('global')}
            >
              <FaEarthAsia size={14} aria-hidden="true" />
              <span>Global</span>
            </button>
          </div>
        </div>
      )}

      {/* AREA KONTEN UTAMA */}
      <div className={styles.bodyArea}>
        {activePersonalRoom ? (
          /* ================= RUANG OBROLAN PERSONAL ================= */
          <div className={styles.roomLayout}>
            <div className={styles.messagesStream}>
              {loadingPersonalChat ? (
                <div className={styles.emptyBlock}>
                  <FaSpinner className={styles.spinAnim} aria-hidden="true" />
                  <p>Memuat pesan pribadi...</p>
                </div>
              ) : personalChatPermissionDenied ? (
                <div className={styles.emptyBlock}>
                  <FaMessage className={styles.emptyIcon} aria-hidden="true" />
                  <h4>Aturan Chat Pribadi Belum Aktif</h4>
                  <p>
                    Perbarui file firestore.rules di Firebase Console dan pastikan kalian saling follow untuk berkirim pesan.
                  </p>
                </div>
              ) : personalMessages.length > 0 ? (
                personalMessages.map((msg, index) => {
                  const isSelf = msg.uid === currentUser?.uid;
                  return (
                    <div
                      key={msg.id || index}
                      className={`${styles.msgRow} ${isSelf ? styles.msgSelf : styles.msgOther}`}
                    >
                      <div className={styles.msgBubble}>
                        <p className={styles.msgText}>{msg.pesan || msg.text}</p>
                        <div className={styles.msgMeta}>
                          {msg.createdAt > 0 && (
                            <span className={styles.msgTime}>{formatChatTime(msg.createdAt)}</span>
                          )}
                          {renderMessageStatus(msg)}
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className={styles.emptyBlock}>
                  <FaMessage className={styles.emptyIcon} aria-hidden="true" />
                  <h4>Mulai Obrolan</h4>
                  <p>
                    Kirim pesan pertama ke{' '}
                    <strong>{activePersonalRoom.name || activePersonalRoom.username}</strong>.
                  </p>
                </div>
              )}
              {isActiveRoomTyping && (
                <div className={`${styles.msgRow} ${styles.msgOther}`}>
                  <div className={styles.typingBubble} aria-label="Sedang mengetik">
                    <span className={styles.typingDot} />
                    <span className={styles.typingDot} />
                    <span className={styles.typingDot} />
                  </div>
                </div>
              )}
              <div ref={personalChatEndRef} />
            </div>

            <form onSubmit={handleSendPersonalChat} className={styles.composerBar}>
              <input
                type="text"
                className={styles.composerInput}
                placeholder="Ketik pesan..."
                maxLength={CHAT_MAX_LENGTH}
                value={inputPersonalChat}
                onChange={handlePersonalInputChange}
                onBlur={() => {
                  if (activePersonalRoom?.id) emitTypingStop?.(activePersonalRoom.id);
                }}
                disabled={sendingPersonalChat}
              />
              <button
                type="submit"
                className={styles.sendBtn}
                aria-label="Kirim pesan"
                disabled={sendingPersonalChat || !inputPersonalChat.trim()}
              >
                <FaPaperPlane size={15} aria-hidden="true" />
              </button>
            </form>
          </div>
        ) : chatSubTab === 'teman' ? (
          /* ================= TAB TEMAN (HANYA SALING FOLLOW) ================= */
          <div
            className={`${styles.contactListScroll} ${
              reserveBottomDock ? styles.contactListScrollWithDock : ''
            }`}
          >
            {loadingUsers || loadingFollows ? (
              <div className={styles.emptyBlock}>
                <FaSpinner className={styles.spinAnim} aria-hidden="true" />
                <p>Memuat daftar teman...</p>
              </div>
            ) : (
              <>
                {friendUsers.length > 0 ? (
                  friendUsers.map((user) => renderContactRow(user, true))
                ) : !trimmedQuery ? (
                  <div className={styles.emptyBlock}>
                    <FaUserGroup className={styles.emptyIcon} aria-hidden="true" />
                    <h4>
                      {followPermissionDenied ? 'Aturan Database Belum Aktif' : 'Belum Ada Teman'}
                    </h4>
                    <p>
                      {followPermissionDenied
                        ? 'Deploy ulang file firestore.rules ke proyek Firebase Anda agar daftar pengikut, mengikuti, dan teman saling follow dapat dimuat.'
                        : 'Cari pengguna di kolom pencarian untuk diikuti, atau ketuk ikon lonceng di samping pencarian untuk follback pengikut. Teman muncul setelah saling follow.'}
                    </p>
                  </div>
                ) : null}

                {trimmedQuery && otherMatchingUsers.length > 0 && (
                  <>
                    <div className={styles.listSectionLabel}>Pengguna Lainnya</div>
                    {otherMatchingUsers.map((user) => renderContactRow(user, false))}
                  </>
                )}

                {trimmedQuery && friendUsers.length === 0 && otherMatchingUsers.length === 0 && (
                  <div className={styles.emptyBlock}>
                    <p>Tidak ada pengguna cocok dengan &ldquo;{searchQuery}&rdquo;.</p>
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          /* ================= TAB GLOBAL CHAT ================= */
          <div className={styles.roomLayout}>
            <div className={styles.messagesStream}>
              {loadingGlobalChat ? (
                <div className={styles.emptyBlock}>
                  <FaSpinner className={styles.spinAnim} aria-hidden="true" />
                  <p>Memuat obrolan global...</p>
                </div>
              ) : globalChatPermissionDenied ? (
                <div className={styles.emptyBlock}>
                  <FaEarthAsia className={styles.emptyIcon} aria-hidden="true" />
                  <h4>Aturan Chat Global Belum Aktif</h4>
                  <p>
                    Perbarui file firestore.rules di Firebase Console agar obrolan global dapat dimuat dan dikirim.
                  </p>
                </div>
              ) : filteredGlobalMessages.length > 0 ? (
                filteredGlobalMessages.map((msg, index) => {
                  const isSelf = msg.uid === currentUser?.uid;
                  return (
                    <div
                      key={msg.id || index}
                      className={`${styles.msgRow} ${isSelf ? styles.msgSelf : styles.msgOther}`}
                    >
                      <div className={styles.msgBubble}>
                        {!isSelf && (
                          <span className={styles.msgSender}>
                            {msg.name || msg.username || 'Siswa'}
                          </span>
                        )}
                        <p className={styles.msgText}>{msg.pesan || msg.text}</p>
                        {msg.createdAt > 0 && (
                          <div className={styles.msgMeta}>
                            <span className={styles.msgTime}>{formatChatTime(msg.createdAt)}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className={styles.emptyBlock}>
                  <FaEarthAsia className={styles.emptyIcon} aria-hidden="true" />
                  <h4>{trimmedQuery ? 'Pesan tidak ditemukan' : 'Belum ada obrolan global'}</h4>
                  <p>
                    {trimmedQuery
                      ? `Tidak ada pesan global cocok dengan "${searchQuery}".`
                      : 'Tulis pesan di bawah untuk memulai diskusi bersama.'}
                  </p>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChat(e);
              }}
              className={styles.composerBar}
            >
              <input
                type="text"
                className={styles.composerInput}
                placeholder="Ketik pesan ke chat global..."
                maxLength={CHAT_MAX_LENGTH}
                value={inputChat}
                onChange={(e) => setInputChat(e.target.value)}
                disabled={sendingGlobalChat}
              />
              <button
                type="submit"
                className={styles.sendBtn}
                aria-label="Kirim pesan global"
                disabled={sendingGlobalChat || !inputChat.trim()}
              >
                <FaPaperPlane size={15} aria-hidden="true" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Pop-up card detail ringkas pengguna */}
      <UserQuickCardModal
        user={quickCardUser}
        isSelf={Boolean(quickCardUser && quickCardUser.id === currentUser?.uid)}
        isFollowing={Boolean(quickCardUser && followingIdSet.has(quickCardUser.id))}
        isFollower={Boolean(quickCardUser && followerIdSet.has(quickCardUser.id))}
        busy={Boolean(quickCardUser && followBusyId === quickCardUser.id)}
        onClose={() => setQuickCardUser(null)}
        onViewProfile={handleViewProfileFromCard}
        onToggleFollow={handleToggleFollowFromCard}
        onOpenChat={handleOpenChatFromCard}
      />

      {/* Modal konfirmasi saat berhenti mengikuti teman yang sudah saling follow */}
      <ConfirmUnfollowModal
        isOpen={Boolean(confirmUnfollowState)}
        targetUser={confirmUnfollowState?.user}
        busy={Boolean(
          confirmUnfollowState?.user &&
            followBusyId === (confirmUnfollowState.user.id || confirmUnfollowState.user.uid)
        )}
        onCancel={() => setConfirmUnfollowState(null)}
        onConfirm={() => {
          if (!confirmUnfollowState?.user) return;
          const uid = confirmUnfollowState.user.id || confirmUnfollowState.user.uid;
          executeUnfollow(uid, confirmUnfollowState.label, confirmUnfollowState.closeRoomAfter);
        }}
      />
    </div>
  );
};

export default ChatDashboardSection;
