// client/src/pages/LeaderboardPage.jsx
// Halaman papan peringkat dengan cache instan dan skeleton shimmer inline.

import React, { useState, useEffect } from 'react';
import styles from './LeaderboardPage.module.css';
import { FaCrown, FaMedal, FaTrophy, FaStar, FaXmark } from 'react-icons/fa6';
import { useAuth } from '../contexts/AuthContext';
import { readSessionCache, writeSessionCache } from '../utils/cache';

const CACHE_KEY = 'qp_cached_leaderboard';

// Placeholder loading khusus area podium & daftar saat cache belum tersedia
const LeaderboardSkeleton = () => (
  <div className={styles.skeletonWrapper} aria-busy="true" aria-label="Memuat papan peringkat">
    <div className={styles.skeletonPodiumRow}>
      <div className={styles.skeletonPodiumCol}>
        <div className={`${styles.skeletonCircle} ${styles.shimmer}`} />
        <div className={`${styles.skeletonBar} ${styles.shimmer}`} style={{ width: '56px', height: '12px' }} />
        <div className={`${styles.skeletonBlock} ${styles.shimmer}`} style={{ height: '64px' }} />
      </div>
      <div className={styles.skeletonPodiumCol}>
        <div className={`${styles.skeletonCircle} ${styles.shimmer}`} />
        <div className={`${styles.skeletonBar} ${styles.shimmer}`} style={{ width: '64px', height: '12px' }} />
        <div className={`${styles.skeletonBlock} ${styles.shimmer}`} style={{ height: '90px' }} />
      </div>
      <div className={styles.skeletonPodiumCol}>
        <div className={`${styles.skeletonCircle} ${styles.shimmer}`} />
        <div className={`${styles.skeletonBar} ${styles.shimmer}`} style={{ width: '56px', height: '12px' }} />
        <div className={`${styles.skeletonBlock} ${styles.shimmer}`} style={{ height: '50px' }} />
      </div>
    </div>

    <div className={styles.rankList}>
      {[0, 1, 2, 3].map((idx) => (
        <div key={idx} className={styles.skeletonRow}>
          <div className={`${styles.skeletonBar} ${styles.shimmer}`} style={{ width: '18px', height: '14px' }} />
          <div className={`${styles.skeletonMiniAvatar} ${styles.shimmer}`} />
          <div className={`${styles.skeletonBar} ${styles.shimmer}`} style={{ flex: 1, height: '14px', maxWidth: '140px' }} />
          <div className={`${styles.skeletonBar} ${styles.shimmer}`} style={{ width: '64px', height: '14px', marginLeft: 'auto' }} />
        </div>
      ))}
    </div>
  </div>
);

const LeaderboardPage = () => {
  const { getLeaderboardData, currentUser } = useAuth();
  const initialCache = readSessionCache(CACHE_KEY, null);
  const [ranks, setRanks] = useState(Array.isArray(initialCache) ? initialCache : []);
  const [loading, setLoading] = useState(!Array.isArray(initialCache));
  const [error, setError] = useState(null);
  const [selectedAvatar, setSelectedAvatar] = useState(null);

  // Sinkronisasi data papan peringkat di latar belakang
  useEffect(() => {
    let isMounted = true;

    const fetchLeaderboard = async () => {
      try {
        const leaderboardData = await getLeaderboardData();
        if (!isMounted) return;
        const safeList = leaderboardData || [];
        writeSessionCache(CACHE_KEY, safeList);
        setRanks(safeList);
        setError(null);
      } catch (err) {
        if (!isMounted) return;
        if (!readSessionCache(CACHE_KEY, null)) {
          setError('Gagal memuat data papan peringkat. Silakan coba lagi nanti.');
        }
        console.error(err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchLeaderboard();
    return () => {
      isMounted = false;
    };
  }, [getLeaderboardData]);

  const getInitial = (name) => (name ? name.charAt(0).toUpperCase() : 'U');

  const handleAvatarClick = (e, photoUrl, name) => {
    e.stopPropagation();
    const fallbackUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'User')}&background=1d90f5&color=fff`;
    setSelectedAvatar({ url: photoUrl || fallbackUrl, name: name || 'User' });
  };

  const renderContent = () => {
    if (loading && ranks.length === 0) return <LeaderboardSkeleton />;
    if (error && ranks.length === 0) return <div className={styles.errorText}>{error}</div>;
    if (ranks.length === 0) return <div className={styles.errorText}>Belum ada kompetitor aktif.</div>;

    const top3 = ranks.slice(0, 3);
    const remainingPlayers = ranks.slice(3);

    // Urutan visual podium: Juara 2 (kiri), Juara 1 (tengah), Juara 3 (kanan)
    const podiumOrder = [
      top3[1] && { player: top3[1], originalRank: 2, positionClass: styles.silverPodium, delay: '0.12s' },
      top3[0] && { player: top3[0], originalRank: 1, positionClass: styles.goldPodium, delay: '0s' },
      top3[2] && { player: top3[2], originalRank: 3, positionClass: styles.bronzePodium, delay: '0.18s' }
    ].filter(Boolean);

    return (
      <>
        {/* Podium 3 Besar */}
        <div className={styles.podiumContainer}>
          {podiumOrder.map(({ player, originalRank, positionClass, delay }) => {
            const isMe = player.uid === currentUser?.uid;
            const playerLabel = player.username || player.name || 'User';
            return (
              <div
                key={player.uid || player.id}
                className={`${styles.podiumColumn} ${positionClass} ${isMe ? styles.podiumMe : ''}`}
                style={{ '--anim-delay': delay }}
              >
                <div className={styles.podiumAvatarWrapper}>
                  {originalRank === 1 && <FaCrown className={styles.crownIcon} />}
                  {player.photoURL ? (
                    <img
                      src={player.photoURL}
                      alt={playerLabel}
                      className={styles.podiumAvatar}
                      onClick={(e) => handleAvatarClick(e, player.photoURL, playerLabel)}
                    />
                  ) : (
                    <div
                      className={styles.podiumAvatarFallback}
                      onClick={(e) => handleAvatarClick(e, null, playerLabel)}
                    >
                      {getInitial(playerLabel)}
                    </div>
                  )}
                  <span className={styles.podiumRankBadge}>
                    {originalRank === 1 ? <FaTrophy /> : <FaMedal />}
                  </span>
                </div>
                <div className={styles.podiumInfo}>
                  <span className={styles.podiumName}>
                    {isMe ? 'Kamu' : playerLabel}
                  </span>
                  <span className={styles.podiumScore}>
                    <FaStar className={styles.starIconMini} />
                    {player.score?.toLocaleString('id-ID') || 0}
                  </span>
                </div>
                <div className={styles.podiumBase}>
                  <span className={styles.podiumNumber}>{originalRank}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Daftar Peringkat Lanjutan (Rank 4+) */}
        <div className={styles.rankList}>
          {remainingPlayers.map((player, index) => {
            const actualRank = index + 4;
            const isCurrentUser = player.uid === currentUser?.uid;
            const playerLabel = player.username || player.name || 'User';

            return (
              <div
                key={player.uid || player.id}
                className={`${styles.rankItem} ${isCurrentUser ? styles.currentUser : ''}`}
                style={{ '--row-index': index }}
              >
                <div className={styles.rankLeftSection}>
                  <span className={styles.rankNumber}>{actualRank}</span>
                  <div className={styles.avatarClickableWrapper}>
                    {player.photoURL ? (
                      <img
                        src={player.photoURL}
                        alt={playerLabel}
                        className={styles.avatar}
                        onClick={(e) => handleAvatarClick(e, player.photoURL, playerLabel)}
                      />
                    ) : (
                      <div
                        className={styles.avatarFallback}
                        onClick={(e) => handleAvatarClick(e, null, playerLabel)}
                      >
                        {getInitial(playerLabel)}
                      </div>
                    )}
                  </div>
                  <span className={styles.name}>
                    {isCurrentUser ? 'Kamu (Di Sini)' : playerLabel}
                  </span>
                </div>
                <div className={styles.rankRightSection}>
                  <span className={styles.score}>
                    {player.score?.toLocaleString('id-ID') || 0} <span className={styles.poinLabel}>Poin</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </>
    );
  };

  return (
    <div className={styles.leaderboardContainer}>
      <header className={styles.headerArea}>
        <h1 className={styles.title}>Papan Peringkat</h1>
        <p className={styles.description}>Uji keahlian otakmu bersama jawara sekolah lainnya!</p>
      </header>

      {renderContent()}

      {/* Modal Preview Foto Profil */}
      {selectedAvatar && (
        <div className={styles.modalOverlay} onClick={() => setSelectedAvatar(null)}>
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className={styles.modalCloseBtn}
              onClick={() => setSelectedAvatar(null)}
              aria-label="Tutup pratinjau foto"
            >
              <FaXmark />
            </button>
            <img src={selectedAvatar.url} alt={selectedAvatar.name} className={styles.modalImageImg} />
            <h3 className={styles.modalImageTitle}>{selectedAvatar.name}</h3>
          </div>
        </div>
      )}
    </div>
  );
};

export default LeaderboardPage;
