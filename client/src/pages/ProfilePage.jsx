// client/src/pages/ProfilePage.jsx
// Halaman profil dengan tampilan view modern (default) + mode edit lewat tombol pensil di kanan atas.

import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import {
  collection,
  doc,
  onSnapshot,
  writeBatch,
  increment,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../config/firebaseConfig';
import { useAuth } from '../contexts/AuthContext';
import { followUser, unfollowUser } from '../services/followService';
import { ConfirmUnfollowModal } from '../components/ui/UserQuickCardModal';
import styles from './ProfilePage.module.css';
import { toast } from 'react-hot-toast';
import {
  FaPencil,
  FaArrowLeft,
  FaShieldHalved,
  FaRotate,
  FaArrowsLeftRight,
  FaCheck,
  FaXmark,
  FaTrashCan,
  FaTrophy,
  FaFire,
  FaLayerGroup,
  FaHeart,
  FaRegHeart,
  FaAward,
  FaStar,
  FaMedal,
  FaBookOpen,
  FaCircleQuestion,
  FaCalculator,
  FaFlask,
  FaEarthAsia,
  FaLanguage,
  FaBook,
  FaChevronRight,
  FaUserGroup,
  FaUserCheck,
  FaUserPlus,
  FaMessage,
} from 'react-icons/fa6';

// Data pratinjau progres per mata pelajaran (dipakai jika belum tersimpan di Firestore)
const DEFAULT_SUBJECT_PROGRESS = [
  { id: 'mtk', name: 'Matematika', materiDone: 14, materiTotal: 16, quizDone: 8, quizTotal: 10 },
  { id: 'ipa', name: 'Sains (IPA)', materiDone: 10, materiTotal: 14, quizDone: 6, quizTotal: 10 },
  { id: 'bing', name: 'Bahasa Inggris', materiDone: 8, materiTotal: 12, quizDone: 5, quizTotal: 8 },
  { id: 'ips', name: 'IPS', materiDone: 5, materiTotal: 12, quizDone: 3, quizTotal: 8 },
  { id: 'indonesia', name: 'Bahasa Indonesia', materiDone: 4, materiTotal: 10, quizDone: 2, quizTotal: 8 },
];

const getSubjectIcon = (id) => {
  const key = String(id || '').toLowerCase();
  if (key === 'mtk') return FaCalculator;
  if (key === 'ipa') return FaFlask;
  if (key === 'ips') return FaEarthAsia;
  if (key === 'bing' || key === 'en') return FaLanguage;
  return FaBook;
};

const ProfilePage = ({ targetUserId = null }) => {
  const {
    currentUser,
    authProviders = [],
    updateUserProfile,
    sendPasswordReset,
    deleteAccount,
    updateProfilePicture,
  } = useAuth();
  const navigate = useNavigate();
  const { userId: paramUserId } = useParams();
  const location = useLocation();
  const fileInputRef = useRef(null);
  const canvasRef = useRef(null);

  const viewedUid = targetUserId || paramUserId || currentUser?.uid || null;
  const isOwnProfile = Boolean(currentUser?.uid && viewedUid === currentUser.uid);
  const backTo = location.state?.backTo || null;
  const backTab = location.state?.backTab || null;

  // Mode tampilan: false = View Profil (default), true = Edit Profil
  const [isEditMode, setIsEditMode] = useState(false);

  // Data live dari Firestore users/{viewedUid}, followers/following & status like
  const [liveDoc, setLiveDoc] = useState(null);
  const [profileLoadError, setProfileLoadError] = useState(false);
  const [profileNotFound, setProfileNotFound] = useState(false);
  const [hasLiked, setHasLiked] = useState(false);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [isFollowingTarget, setIsFollowingTarget] = useState(false);
  const [isFollowedByTarget, setIsFollowedByTarget] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [showUnfollowConfirm, setShowUnfollowConfirm] = useState(false);

  // State Form Edit Profil
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);

  // State Editor Foto (Mobile Touch Optimized)
  const [sourceImage, setSourceImage] = useState(null);
  const [editorMode, setEditorMode] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [isMirrored, setIsMirrored] = useState(false);

  // Posisi Geser Gambar (Offset internal viewport)
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  // State khusus kalkulasi cubitan 2 jari di HP (Pinch Zoom)
  const [initialTouchDistance, setInitialTouchDistance] = useState(null);
  const [initialZoom, setInitialZoom] = useState(1);

  const VIEWPORT_SIZE = 220;

  // State Keamanan, Like & Modal Pelajaran
  const [uploading, setUploading] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);
  const [showSubjectsModal, setShowSubjectsModal] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [confirmationEmail, setConfirmationEmail] = useState('');
  const [confirmationPassword, setConfirmationPassword] = useState('');
  const requiresPasswordForDelete = authProviders.includes('password');
  const isGoogleOnlyForDelete =
    !requiresPasswordForDelete && authProviders.includes('google.com');

  // Sinkronisasi data profil langsung dari Firestore
  useEffect(() => {
    if (!viewedUid) {
      setLiveDoc(null);
      setProfileLoadError(false);
      setProfileNotFound(false);
      return undefined;
    }

    setProfileLoadError(false);
    setProfileNotFound(false);
    const userRef = doc(db, 'users', viewedUid);
    const unsubscribe = onSnapshot(
      userRef,
      (snap) => {
        if (snap.exists()) {
          setLiveDoc({ uid: snap.id, ...snap.data() });
          setProfileNotFound(false);
        } else {
          setLiveDoc(null);
          setProfileNotFound(true);
        }
      },
      (err) => {
        if (err?.code === 'permission-denied') {
          console.warn('Akses profil pengguna ditolak. Deploy ulang firestore.rules terbaru.');
          setProfileLoadError(true);
        } else {
          console.error('Gagal menyinkronkan profil dari Firestore:', err);
          setProfileLoadError(true);
        }
      }
    );
    return () => unsubscribe();
  }, [viewedUid]);

  // Reset mode edit saat berpindah profil
  useEffect(() => {
    setIsEditMode(false);
    setShowUnfollowConfirm(false);
  }, [viewedUid]);

  // Sinkronisasi status like pengguna login terhadap profil orang lain
  useEffect(() => {
    if (!currentUser?.uid || !viewedUid || isOwnProfile) {
      setHasLiked(false);
      return undefined;
    }

    const receiptRef = doc(db, 'users', viewedUid, 'likedBy', currentUser.uid);
    const unsubscribe = onSnapshot(
      receiptRef,
      (snap) => {
        setHasLiked(snap.exists());
      },
      () => {
        setHasLiked(false);
      }
    );
    return () => unsubscribe();
  }, [currentUser?.uid, viewedUid, isOwnProfile]);

  // Sinkronisasi jumlah Pengikut & Mengikuti (hanya pada profil sendiri demi menjaga privasi daftar pengikut pengguna lain)
  useEffect(() => {
    if (!viewedUid || !isOwnProfile) {
      setFollowersCount(0);
      setFollowingCount(0);
      return undefined;
    }

    const followersRef = collection(db, 'users', viewedUid, 'followers');
    const followingRef = collection(db, 'users', viewedUid, 'following');

    const unsubFollowers = onSnapshot(
      followersRef,
      (snap) => {
        setFollowersCount(snap.size);
      },
      (err) => {
        if (err?.code === 'permission-denied') {
          console.warn('Akses subkoleksi pengikut belum diizinkan. Deploy ulang firestore.rules untuk mengaktifkan sinkronisasi.');
        } else {
          console.error('Gagal menyinkronkan pengikut dari Firestore:', err);
        }
        setFollowersCount(0);
      }
    );

    const unsubFollowing = onSnapshot(
      followingRef,
      (snap) => {
        setFollowingCount(snap.size);
      },
      (err) => {
        if (err?.code === 'permission-denied') {
          console.warn('Akses subkoleksi mengikuti belum diizinkan. Deploy ulang firestore.rules untuk mengaktifkan sinkronisasi.');
        } else {
          console.error('Gagal menyinkronkan mengikuti dari Firestore:', err);
        }
        setFollowingCount(0);
      }
    );

    return () => {
      unsubFollowers();
      unsubFollowing();
    };
  }, [viewedUid, isOwnProfile]);

  // Sinkronisasi status relasi follow milik pengguna saat ini terhadap profil orang lain
  useEffect(() => {
    if (!currentUser?.uid || !viewedUid || isOwnProfile) {
      setIsFollowingTarget(false);
      setIsFollowedByTarget(false);
      return undefined;
    }

    const myFollowingRef = doc(db, 'users', currentUser.uid, 'following', viewedUid);
    const myFollowerRef = doc(db, 'users', currentUser.uid, 'followers', viewedUid);

    const unsubFollowing = onSnapshot(
      myFollowingRef,
      (snap) => setIsFollowingTarget(snap.exists()),
      () => setIsFollowingTarget(false)
    );
    const unsubFollower = onSnapshot(
      myFollowerRef,
      (snap) => setIsFollowedByTarget(snap.exists()),
      () => setIsFollowedByTarget(false)
    );

    return () => {
      unsubFollowing();
      unsubFollower();
    };
  }, [currentUser?.uid, viewedUid, isOwnProfile]);

  const profileData = liveDoc
    ? (isOwnProfile ? { ...currentUser, ...liveDoc } : liveDoc)
    : (isOwnProfile ? currentUser || {} : {});

  useEffect(() => {
    if (profileData?.uid) {
      setName(profileData.name || profileData.displayName || '');
      setUsername(
        profileData.username ||
          (profileData.email ? profileData.email.split('@')[0] : '')
      );
    }
  }, [profileData?.uid, profileData?.name, profileData?.displayName, profileData?.username, profileData?.email]);

  // Handler memuat file gambar dari HP
  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Harap pilih file gambar valid.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        setSourceImage(img);
        setRotation(0);
        setIsMirrored(false);

        const scaleX = VIEWPORT_SIZE / img.width;
        const scaleY = VIEWPORT_SIZE / img.height;
        const baseScale = Math.max(scaleX, scaleY);

        setZoom(baseScale);

        const startX = (VIEWPORT_SIZE - img.width * baseScale) / 2;
        const startY = (VIEWPORT_SIZE - img.height * baseScale) / 2;

        setOffset({ x: startX, y: startY });
        setEditorMode(true);
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const getDistance = (touches) => {
    return Math.hypot(
      touches[0].clientX - touches[1].clientX,
      touches[0].clientY - touches[1].clientY
    );
  };

  const handleTouchStart = (e) => {
    if (e.touches.length === 1) {
      setIsDragging(true);
      setDragStart({
        x: e.touches[0].clientX - offset.x,
        y: e.touches[0].clientY - offset.y,
      });
      setInitialTouchDistance(null);
    } else if (e.touches.length === 2) {
      setIsDragging(false);
      const dist = getDistance(e.touches);
      setInitialTouchDistance(dist);
      setInitialZoom(zoom);
    }
  };

  const handleTouchMove = (e) => {
    if (e.touches.length === 1 && isDragging) {
      setOffset({
        x: e.touches[0].clientX - dragStart.x,
        y: e.touches[0].clientY - dragStart.y,
      });
    } else if (e.touches.length === 2 && initialTouchDistance) {
      const currentDist = getDistance(e.touches);
      const factor = currentDist / initialTouchDistance;

      const scaleX = VIEWPORT_SIZE / sourceImage.width;
      const scaleY = VIEWPORT_SIZE / sourceImage.height;
      const minAllowedZoom = Math.max(scaleX, scaleY);

      const newZoom = Math.max(
        minAllowedZoom,
        Math.min(minAllowedZoom * 4, initialZoom * factor)
      );
      setZoom(newZoom);
    }
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
    setInitialTouchDistance(null);
  };

  const handleMouseDown = (e) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
  };

  const handleMouseMove = (e) => {
    if (!isDragging) return;
    setOffset({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
  };

  const handleSaveCrop = async () => {
    if (!sourceImage) return;
    setUploading(true);
    setEditorMode(false);

    try {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');

      const outputSize = 400;
      canvas.width = outputSize;
      canvas.height = outputSize;
      ctx.clearRect(0, 0, outputSize, outputSize);

      const renderRatio = outputSize / VIEWPORT_SIZE;

      ctx.save();
      ctx.translate(outputSize / 2, outputSize / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(isMirrored ? -1 : 1, 1);

      const drawWidth = sourceImage.width * zoom * renderRatio;
      const drawHeight = sourceImage.height * zoom * renderRatio;

      const drawX = (offset.x - VIEWPORT_SIZE / 2) * renderRatio + drawWidth / 2;
      const drawY = (offset.y - VIEWPORT_SIZE / 2) * renderRatio + drawHeight / 2;

      ctx.drawImage(
        sourceImage,
        -drawWidth / 2 + drawX,
        -drawHeight / 2 + drawY,
        drawWidth,
        drawHeight
      );

      ctx.restore();

      canvas.toBlob(
        async (blob) => {
          if (!blob) {
            toast.error('Gagal mengekspor gambar.');
            setUploading(false);
            return;
          }
          const croppedFile = new File([blob], 'avatar_fixed_crop.jpg', {
            type: 'image/jpeg',
          });
          await updateProfilePicture(croppedFile);
          toast.success('Foto profil berhasil diperbarui!');
          setUploading(false);
        },
        'image/jpeg',
        0.95
      );
    } catch (error) {
      console.error(error);
      toast.error('Gagal memperbarui foto profil.');
      setUploading(false);
    }
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanUsername = username
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._]/g, '');
    if (!cleanName) {
      toast.error('Nama lengkap tidak boleh kosong.');
      return;
    }
    if (cleanUsername.length < 3) {
      toast.error('Username minimal 3 karakter.');
      return;
    }
    setLoading(true);
    try {
      await updateUserProfile({ name: cleanName, username: cleanUsername });
      setUsername(cleanUsername);
      toast.success('Data profil berhasil diperbarui!');
      setIsEditMode(false);
    } catch {
      toast.error('Gagal memperbarui data profil.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!currentUser?.email) return;
    setResettingPassword(true);
    try {
      await sendPasswordReset(currentUser.email);
    } catch (err) {
      console.error(err);
    } finally {
      setResettingPassword(false);
    }
  };

  const openDeleteModal = () => {
    setConfirmationEmail('');
    setConfirmationPassword('');
    setShowDeleteModal(true);
  };
  const closeDeleteModal = () => {
    setShowDeleteModal(false);
    setConfirmationPassword('');
  };

  const handleDeleteAccount = async () => {
    if (confirmationEmail.toLowerCase() !== currentUser.email.toLowerCase()) {
      toast.error('Email tidak cocok.');
      return;
    }
    if (requiresPasswordForDelete && !confirmationPassword) {
      toast.error('Masukkan kata sandi Anda untuk konfirmasi.');
      return;
    }
    setDeletingAccount(true);
    try {
      await deleteAccount({ password: confirmationPassword });
      setShowDeleteModal(false);
      setConfirmationPassword('');
    } catch {
      // Error sudah ditangani dan ditampilkan oleh AuthContext
    } finally {
      setDeletingAccount(false);
    }
  };

  // Nilai live dari Firestore (fallback rapi jika field belum tersedia)
  const displayName = profileData?.name || profileData?.displayName || 'Siswa QuizPride';
  const displayUsername =
    profileData?.username ||
    (profileData?.email ? profileData.email.split('@')[0] : 'pelajar');
  const userInitial = displayName.charAt(0).toUpperCase() || 'U';
  const isAdmin = profileData?.role === 'admin';
  const liveScore = Number(profileData?.score ?? 0);
  const liveStreak = Number(profileData?.streak ?? 0);
  const liveLevel = Number(profileData?.level ?? 1);
  const rawLikes = profileData?.likes;
  const likesCount =
    typeof rawLikes === 'number' && Number.isFinite(rawLikes)
      ? Math.max(0, Math.floor(rawLikes))
      : 0;

  const handleToggleLike = async () => {
    if (!currentUser?.uid || !viewedUid || isOwnProfile || likeBusy) return;
    setLikeBusy(true);
    try {
      const targetRef = doc(db, 'users', viewedUid);
      const receiptRef = doc(db, 'users', viewedUid, 'likedBy', currentUser.uid);
      const batch = writeBatch(db);

      if (hasLiked) {
        batch.delete(receiptRef);
        batch.update(targetRef, { likes: increment(-1) });
      } else {
        batch.set(receiptRef, { createdAt: serverTimestamp() });
        batch.update(targetRef, { likes: increment(1) });
      }

      await batch.commit();
    } catch (err) {
      console.error('Gagal memperbarui like profil:', err);
      toast.error('Gagal memperbarui like profil.');
    } finally {
      setLikeBusy(false);
    }
  };

  const isMutualFriend = Boolean(!isOwnProfile && isFollowingTarget && isFollowedByTarget);

  const handleBackNavigation = () => {
    if (isEditMode) {
      setIsEditMode(false);
      return;
    }
    if (backTo) {
      navigate(backTo, backTab ? { state: { openTab: backTab } } : undefined);
      return;
    }
    navigate(-1);
  };

  const executeUnfollow = async () => {
    if (!currentUser?.uid || !viewedUid || isOwnProfile || followBusy) return;
    setFollowBusy(true);
    try {
      await unfollowUser(currentUser.uid, viewedUid);
      toast.success(`Berhenti mengikuti @${displayUsername}.`);
      setShowUnfollowConfirm(false);
    } catch (err) {
      console.error('Gagal berhenti mengikuti:', err);
      toast.error('Gagal berhenti mengikuti pengguna.');
    } finally {
      setFollowBusy(false);
    }
  };

  const handleFollowToggle = async () => {
    if (!currentUser?.uid || !viewedUid || isOwnProfile || followBusy) return;
    if (isFollowingTarget) {
      if (isMutualFriend) {
        setShowUnfollowConfirm(true);
        return;
      }
      await executeUnfollow();
      return;
    }

    setFollowBusy(true);
    try {
      await followUser(currentUser.uid, viewedUid);
      toast.success(
        isFollowedByTarget
          ? `Berhasil follback @${displayUsername}! Sekarang kalian berteman.`
          : `Berhasil mengikuti @${displayUsername}.`
      );
    } catch (err) {
      console.error('Gagal mengikuti pengguna:', err);
      toast.error('Gagal mengikuti pengguna. Pastikan aturan Firestore terbaru sudah di-deploy.');
    } finally {
      setFollowBusy(false);
    }
  };

  const handleOpenPrivateChat = () => {
    if (!isMutualFriend || !viewedUid) return;
    navigate('/forum', {
      state: { openTab: 'chat', openChatUserId: viewedUid },
    });
  };

  // Field bio (fallback rapi bila belum ada di Firestore)
  const hasRealBio = Boolean(profileData?.bio);
  const bioText =
    profileData?.bio || 'Semangat belajar dan raih skor terbaik setiap hari di QuizPride.';

  // Progres per mata pelajaran (pakai data Firestore jika tersedia, jika belum pakai contoh)
  const rawSubjects =
    Array.isArray(profileData?.subjectProgress) && profileData.subjectProgress.length > 0
      ? profileData.subjectProgress
      : DEFAULT_SUBJECT_PROGRESS;

  const subjectStats = rawSubjects
    .map((item) => {
      const materiDone = Number(item.materiDone ?? 0);
      const materiTotal = Math.max(1, Number(item.materiTotal ?? 1));
      const quizDone = Number(item.quizDone ?? 0);
      const quizTotal = Math.max(1, Number(item.quizTotal ?? 1));
      const totalDone = materiDone + quizDone;
      const totalAll = materiTotal + quizTotal;
      const percent = Math.min(100, Math.round((totalDone / totalAll) * 100));
      return {
        ...item,
        materiDone,
        materiTotal,
        quizDone,
        quizTotal,
        totalDone,
        totalAll,
        percent,
      };
    })
    .sort((a, b) => b.percent - a.percent || b.totalDone - a.totalDone);

  const topSubject = subjectStats[0] || DEFAULT_SUBJECT_PROGRESS[0];
  const TopSubjectIcon = getSubjectIcon(topSubject.id);
  const totalMateriDone = subjectStats.reduce((sum, s) => sum + s.materiDone, 0);
  const totalQuizDone = subjectStats.reduce((sum, s) => sum + s.quizDone, 0);

  // Tutup modal progres pelajaran dengan tombol Escape
  useEffect(() => {
    if (!showSubjectsModal) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setShowSubjectsModal(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showSubjectsModal]);

  const achievements = [
    {
      id: 'first',
      title: 'Langkah Awal',
      desc: 'Raih score pertama',
      unlocked: liveScore > 0,
      icon: FaStar,
    },
    {
      id: 'streak',
      title: 'Rajin Belajar',
      desc: 'Streak 3 hari beruntun',
      unlocked: liveStreak >= 3,
      icon: FaFire,
    },
    {
      id: 'scholar',
      title: 'Bintang Kuis',
      desc: 'Kumpulkan 500 score',
      unlocked: liveScore >= 500,
      icon: FaMedal,
    },
  ];

  return (
    <>
      <div className={styles.profileContainer}>
        {/* --- HEADER ATAS (Sticky) --- */}
        <header className={styles.profileHeader}>
          <div className={styles.headerSideLeft}>
            {isEditMode || !isOwnProfile || backTo ? (
              <button
                type="button"
                className={styles.headerIconBtn}
                onClick={handleBackNavigation}
                aria-label="Kembali ke halaman sebelumnya"
                title="Kembali"
              >
                <FaArrowLeft aria-hidden="true" />
              </button>
            ) : isAdmin ? (
              <button
                type="button"
                className={styles.headerIconBtn}
                onClick={() => navigate('/admin')}
                title="Panel Admin"
                aria-label="Panel Admin"
              >
                <FaShieldHalved aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className={styles.headerCenter}>
            <h1 className={styles.headerTitle}>
              {isEditMode ? 'Edit Profil' : isOwnProfile ? 'Profil' : `@${displayUsername}`}
            </h1>
          </div>

          <div className={styles.headerSideRight}>
            {!isEditMode && isOwnProfile && (
              <button
                type="button"
                className={styles.headerIconBtn}
                onClick={() => setIsEditMode(true)}
                title="Edit Profil"
                aria-label="Edit Profil"
              >
                <FaPencil aria-hidden="true" />
              </button>
            )}
          </div>
        </header>

        {!isOwnProfile && (profileLoadError || profileNotFound) ? (
          <div className={styles.sectionCard} style={{ textAlign: 'center', padding: '32px 20px' }}>
            <h3 className={styles.sectionTitle} style={{ marginBottom: '8px' }}>
              {profileNotFound ? 'Profil Tidak Ditemukan' : 'Gagal Memuat Profil'}
            </h3>
            <p className={styles.heroBio}>
              {profileNotFound
                ? 'Akun pengguna ini mungkin sudah tidak tersedia.'
                : 'Deploy ulang aturan Firestore terbaru agar profil pengguna lain dapat ditampilkan dengan aman.'}
            </p>
          </div>
        ) : !isEditMode ? (
          /* ================= MODE VIEW PROFIL ================= */
          <div className={styles.viewContentStack}>
            {/* Hero Identity Card */}
            <section className={styles.heroCard}>
              <div className={styles.heroBanner} aria-hidden="true" />
              <div className={styles.heroBody}>
                <div className={styles.heroAvatarWrap}>
                  {profileData?.photoURL ? (
                    <img
                      src={profileData.photoURL}
                      alt={displayName}
                      className={styles.heroAvatar}
                    />
                  ) : (
                    <div className={styles.heroAvatarFallback}>{userInitial}</div>
                  )}
                  <span className={styles.levelTag}>Lv. {liveLevel}</span>
                </div>

                <h2 className={styles.heroName}>{displayName}</h2>
                <p className={styles.heroUsername}>@{displayUsername}</p>
                <p className={styles.heroBio}>
                  {bioText}
                  {!hasRealBio && isOwnProfile && (
                    <span className={styles.previewTag}>Contoh</span>
                  )}
                </p>

                {/* Baris aksi sosial: pada profil sendiri tampil Pengikut/Mengikuti + Like (abu-abu);
                    pada profil orang lain tampil aksi Follow/Follback/Chat (mutual) + Like */}
                {isOwnProfile ? (
                  <div className={styles.heroSocialRow}>
                    <div className={styles.heroFollowGroup}>
                      <div className={styles.heroFollowItem}>
                        <span className={styles.heroFollowNum}>
                          <FaUserGroup className={styles.heroFollowIcon} aria-hidden="true" />
                          <strong>{followersCount.toLocaleString('id-ID')}</strong>
                        </span>
                        <span className={styles.heroFollowLabel}>Pengikut</span>
                      </div>

                      <div className={styles.heroFollowDivider} aria-hidden="true" />

                      <div className={styles.heroFollowItem}>
                        <span className={styles.heroFollowNum}>
                          <FaUserCheck className={styles.heroFollowIcon} aria-hidden="true" />
                          <strong>{followingCount.toLocaleString('id-ID')}</strong>
                        </span>
                        <span className={styles.heroFollowLabel}>Mengikuti</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className={`${styles.heroLikeBtn} ${styles.heroLikeBtnDisabled}`}
                      disabled
                      title="Tidak dapat menyukai profil sendiri"
                    >
                      <FaRegHeart aria-hidden="true" />
                      <span>Like</span>
                    </button>
                  </div>
                ) : (
                  <div className={styles.heroPublicActionRow}>
                    <button
                      type="button"
                      className={`${styles.heroFollowActionBtn} ${
                        isFollowingTarget ? styles.heroFollowActionMuted : ''
                      }`}
                      onClick={handleFollowToggle}
                      disabled={followBusy}
                    >
                      {isFollowingTarget ? (
                        <FaUserCheck aria-hidden="true" />
                      ) : (
                        <FaUserPlus aria-hidden="true" />
                      )}
                      <span>
                        {followBusy
                          ? '...'
                          : isFollowingTarget
                            ? 'Mengikuti'
                            : isFollowedByTarget
                              ? 'Follback'
                              : 'Ikuti'}
                      </span>
                    </button>

                    {isMutualFriend && (
                      <button
                        type="button"
                        className={styles.heroChatBtn}
                        onClick={handleOpenPrivateChat}
                      >
                        <FaMessage aria-hidden="true" />
                        <span>Chat</span>
                      </button>
                    )}

                    <button
                      type="button"
                      className={`${styles.heroLikeBtn} ${
                        hasLiked ? styles.likeActionActive : ''
                      }`}
                      onClick={handleToggleLike}
                      disabled={likeBusy}
                      aria-pressed={hasLiked}
                      title={hasLiked ? 'Batal suka profil ini' : 'Sukai profil ini'}
                    >
                      {hasLiked ? (
                        <FaHeart aria-hidden="true" />
                      ) : (
                        <FaRegHeart aria-hidden="true" />
                      )}
                      <span>{hasLiked ? 'Disukai' : 'Like'}</span>
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Grid Statistik Utama (4 card statistik murni) */}
            <section className={styles.statsGrid} aria-label="Statistik utama">
              <div className={styles.statCard}>
                <span className={styles.statCardIcon}>
                  <FaTrophy aria-hidden="true" />
                </span>
                <strong className={styles.statCardValue}>
                  {liveScore.toLocaleString('id-ID')}
                </strong>
                <span className={styles.statCardLabel}>Score</span>
              </div>

              <div className={styles.statCard}>
                <span className={styles.statCardIcon}>
                  <FaFire aria-hidden="true" />
                </span>
                <strong className={styles.statCardValue}>{liveStreak} Hari</strong>
                <span className={styles.statCardLabel}>Streak</span>
              </div>

              <div className={styles.statCard}>
                <span className={styles.statCardIcon}>
                  <FaLayerGroup aria-hidden="true" />
                </span>
                <strong className={styles.statCardValue}>Lv. {liveLevel}</strong>
                <span className={styles.statCardLabel}>Level</span>
              </div>

              <div className={styles.statCard}>
                <span className={styles.statCardIcon}>
                  <FaHeart aria-hidden="true" />
                </span>
                <strong className={styles.statCardValue}>
                  {likesCount.toLocaleString('id-ID')}
                </strong>
                <span className={styles.statCardLabel}>Like</span>
              </div>
            </section>

            {/* Rincian (3 blok: Pelajaran paling jago + Materi + Quiz) */}
            <section className={styles.sectionCard}>
              <div className={styles.sectionHeaderRow}>
                <h3 className={styles.sectionTitle}>Rincian</h3>
              </div>
              <div className={styles.rincianGrid}>
                <button
                  type="button"
                  className={`${styles.rincianTile} ${styles.rincianTileClickable}`}
                  onClick={() => setShowSubjectsModal(true)}
                  aria-label="Lihat semua progres mata pelajaran"
                >
                  <span className={styles.rincianIconBox}>
                    <TopSubjectIcon aria-hidden="true" />
                  </span>
                  <strong className={styles.rincianValue}>{topSubject.name}</strong>
                  <span className={styles.rincianLabel}>
                    Paling jago ({topSubject.percent}%)
                  </span>
                  <span className={styles.rincianMoreLink}>
                    Lihat semua <FaChevronRight size={10} aria-hidden="true" />
                  </span>
                </button>

                <div className={styles.rincianTile}>
                  <span className={styles.rincianIconBox}>
                    <FaBookOpen aria-hidden="true" />
                  </span>
                  <strong className={styles.rincianValue}>{totalMateriDone}</strong>
                  <span className={styles.rincianLabel}>Materi Selesai</span>
                </div>

                <div className={styles.rincianTile}>
                  <span className={styles.rincianIconBox}>
                    <FaCircleQuestion aria-hidden="true" />
                  </span>
                  <strong className={styles.rincianValue}>{totalQuizDone}</strong>
                  <span className={styles.rincianLabel}>Quiz Selesai</span>
                </div>
              </div>
            </section>

            {/* Pencapaian */}
            <section className={styles.sectionCard}>
              <div className={styles.sectionHeaderRow}>
                <h3 className={styles.sectionTitle}>
                  <FaAward aria-hidden="true" /> Pencapaian
                </h3>
              </div>
              <div className={styles.achievementGrid}>
                {achievements.map((item) => {
                  const IconComp = item.icon;
                  return (
                    <div
                      key={item.id}
                      className={`${styles.achievementTile} ${
                        item.unlocked ? styles.achievementUnlocked : styles.achievementLocked
                      }`}
                    >
                      <span className={styles.achievementIconBox}>
                        <IconComp aria-hidden="true" />
                      </span>
                      <strong>{item.title}</strong>
                      <span>{item.desc}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        ) : (
          /* ================= MODE EDIT PROFIL ================= */
          <div className={styles.editContentStack}>
            {/* Avatar Editor */}
            <div className={styles.avatarSection}>
              <div
                className={styles.avatarWrapper}
                onClick={() => !uploading && fileInputRef.current.click()}
              >
                {profileData?.photoURL ? (
                  <img
                    src={profileData.photoURL}
                    alt="Avatar"
                    className={styles.profileAvatar}
                  />
                ) : (
                  <div className={styles.avatarFallback}>{userInitial}</div>
                )}
                <div className={styles.editOverlay}>
                  <FaPencil aria-hidden="true" />
                </div>
              </div>
              <p className={styles.avatarHint}>Ketuk foto untuk mengganti avatar</p>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="image/*"
                className={styles.hiddenInput}
              />
              {uploading && (
                <p className={styles.uploadStatusText}>Mengunggah foto profil...</p>
              )}
            </div>

            {/* Form Update Data */}
            <form onSubmit={handleUpdateProfile} className={styles.profileForm}>
              <div className={styles.inputGroup}>
                <label htmlFor="fullName">Nama Lengkap</label>
                <input
                  type="text"
                  id="fullName"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama lengkap (untuk sertifikat)"
                  required
                />
              </div>

              <div className={styles.inputGroup}>
                <label htmlFor="username">Username</label>
                <input
                  type="text"
                  id="username"
                  value={username}
                  onChange={(e) =>
                    setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''))
                  }
                  placeholder="Username tampil di game & chat"
                  minLength={3}
                  maxLength={20}
                  required
                />
              </div>

              <div className={styles.inputGroup}>
                <label>Email</label>
                <input
                  type="email"
                  value={profileData?.email || ''}
                  disabled
                  className={styles.disabledInput}
                />
              </div>

              <button type="submit" className={styles.saveButton} disabled={loading}>
                {loading ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </form>

            {/* Hub Keamanan */}
            <div className={styles.securitySection}>
              <h3>Keamanan Akun</h3>
              <div className={styles.securityActions}>
                <button
                  type="button"
                  onClick={handleResetPassword}
                  className={styles.resetBtn}
                  disabled={resettingPassword}
                >
                  <FaShieldHalved aria-hidden="true" />{' '}
                  {resettingPassword ? 'Mengirim...' : 'Kirim Link Reset Sandi'}
                </button>
                <button
                  type="button"
                  onClick={openDeleteModal}
                  className={styles.deleteBtn}
                >
                  <FaTrashCan aria-hidden="true" /> Hapus Akun Permanen
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* --- ✂️ MOBILE PINCH-TO-ZOOM CROP SQUARE EDITOR WITH GRID --- */}
      {editorMode && sourceImage && (
        <div className={styles.editorOverlay}>
          <div className={styles.editorBox}>
            <h3>Atur & Potong Foto</h3>
            <p className={styles.guideText}>Cubit 2 jari untuk zoom, geser 1 jari untuk memposisikan gambar</p>
            
            {/* Viewport Kotak Persegi dengan Lapisan Garis Grid UX */}
            <div 
              className={styles.cropViewportSquare}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleTouchEnd}
              onMouseLeave={handleTouchEnd}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
            >
              {/* Gambar mentah editor tanpa css object-fit kaku */}
              <img 
                src={sourceImage.src} 
                alt="Source Crop" 
                style={{
                  width: `${sourceImage.width * zoom}px`,
                  height: `${sourceImage.height * zoom}px`,
                  transform: `translate(${offset.x}px, ${offset.y}px) rotate(${rotation}deg) scaleX(${isMirrored ? -1 : 1})`,
                  cursor: isDragging ? 'grabbing' : 'grab'
                }}
                draggable="false"
                className={styles.previewSourceImg}
              />

              {/* Lapisan Garis Bantu Grid UX (Rule of Thirds) */}
              <div className={styles.gridLayer}>
                <div className={styles.gridLineH1}></div>
                <div className={styles.gridLineH2}></div>
                <div className={styles.gridLineV1}></div>
                <div className={styles.gridLineV2}></div>
              </div>
            </div>

            {/* Tombol Aksesoris Fitur Tambahan */}
            <div className={styles.actionToolRow}>
              <button type="button" onClick={() => setIsMirrored(!isMirrored)}>
                <FaArrowsLeftRight /> Mirror Balik
              </button>
              <button type="button" onClick={() => setRotation((prev) => (prev + 90) % 360)}>
                <FaRotate /> Putar 90°
              </button>
            </div>

            {/* Konfirmasi Footer */}
            <div className={styles.editorFooter}>
              <button type="button" className={styles.cancelCropBtn} onClick={() => setEditorMode(false)}>
                <FaXmark /> Batal
              </button>
              <button type="button" className={styles.applyCropBtn} onClick={handleSaveCrop}>
                <FaCheck /> Potong & Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden Canvas Utility */}
      <canvas ref={canvasRef} style={{ display: 'none' }} />

      {/* MODAL HAPUS AKUN */}
      {showDeleteModal && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalContent}>
            <h2>Konfirmasi Hapus Akun</h2>
            <p>
              {requiresPasswordForDelete
                ? 'Tindakan ini tidak bisa dibatalkan. Ketik email dan kata sandi Anda untuk verifikasi ulang:'
                : isGoogleOnlyForDelete
                  ? 'Tindakan ini tidak bisa dibatalkan. Ketik email Anda lalu konfirmasi ulang melalui akun Google:'
                  : 'Tindakan ini tidak bisa dibatalkan. Ketik email Anda untuk konfirmasi:'}
            </p>
            <input
              type="text"
              value={confirmationEmail}
              onChange={(e) => setConfirmationEmail(e.target.value)}
              placeholder="Email Anda"
              className={styles.confirmationInput}
              autoComplete="off"
              disabled={deletingAccount}
            />
            {requiresPasswordForDelete && (
              <input
                type="password"
                value={confirmationPassword}
                onChange={(e) => setConfirmationPassword(e.target.value)}
                placeholder="Kata sandi saat ini"
                className={styles.confirmationInput}
                autoComplete="current-password"
                disabled={deletingAccount}
              />
            )}
            <div className={styles.modalActions}>
              <button onClick={closeDeleteModal} className={styles.modalButtonCancel} disabled={deletingAccount}>Batal</button>
              <button 
                onClick={handleDeleteAccount} 
                className={styles.modalButtonConfirm} 
                disabled={
                  deletingAccount ||
                  confirmationEmail.toLowerCase() !== currentUser?.email?.toLowerCase() ||
                  (requiresPasswordForDelete && !confirmationPassword)
                }
              >
                {deletingAccount ? 'Menghapus...' : isGoogleOnlyForDelete ? 'Verifikasi & Hapus' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL PROGRES SEMUA MATA PELAJARAN */}
      {showSubjectsModal && (
        <div
          className={styles.modalOverlay}
          role="dialog"
          aria-modal="true"
          aria-label="Progres semua mata pelajaran"
          onClick={() => setShowSubjectsModal(false)}
        >
          <div
            className={styles.subjectsModalCard}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.subjectsModalHeader}>
              <div>
                <h3>Progres Mata Pelajaran</h3>
                <p>Urutan dari bidang paling dikuasai</p>
              </div>
              <button
                type="button"
                className={styles.modalCloseIconBtn}
                onClick={() => setShowSubjectsModal(false)}
                aria-label="Tutup modal progres pelajaran"
              >
                <FaXmark aria-hidden="true" />
              </button>
            </div>

            <div className={styles.subjectsModalList}>
              {subjectStats.map((subj, idx) => {
                const SubjIcon = getSubjectIcon(subj.id);
                return (
                  <div key={subj.id} className={styles.subjectProgressItem}>
                    <div className={styles.subjectProgressTop}>
                      <span className={styles.subjectProgressIcon}>
                        <SubjIcon aria-hidden="true" />
                      </span>
                      <div className={styles.subjectProgressMeta}>
                        <div className={styles.subjectProgressNameRow}>
                          <strong>{subj.name}</strong>
                          {idx === 0 && (
                            <span className={styles.topSubjectTag}>Paling Jago</span>
                          )}
                        </div>
                        <span className={styles.subjectProgressSub}>
                          {subj.materiDone}/{subj.materiTotal} materi · {subj.quizDone}/{subj.quizTotal} quiz
                        </span>
                      </div>
                      <span className={styles.subjectPercentTxt}>{subj.percent}%</span>
                    </div>
                    <div className={styles.subjectBarTrack}>
                      <div
                        className={styles.subjectBarFill}
                        style={{ width: `${subj.percent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Konfirmasi unfollow ketika sudah saling follow */}
      <ConfirmUnfollowModal
        isOpen={showUnfollowConfirm}
        targetUser={{ username: displayUsername, name: displayName }}
        busy={followBusy}
        onCancel={() => setShowUnfollowConfirm(false)}
        onConfirm={executeUnfollow}
      />
    </>
  );
};

export default ProfilePage;
