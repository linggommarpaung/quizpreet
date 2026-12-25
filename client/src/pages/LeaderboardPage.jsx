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

  const renderRankRow = (player, rankLabel, isCurrentUser, animIndex = 0) => {
    const playerLabel = player.username || player.name || 'User';
    return (
      <div
        key={`${player.uid || player.id || 'self'}-${rankLabel}`}
        className={`${styles.rankItem} ${isCurrentUser ? styles.currentUser : ''}`}
        style={{ '--row-index': animIndex }}
      >
        <div className={styles.rankLeftSection}>
          <span className={styles.rankNumber}>{rankLabel}</span>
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
            {isCurrentUser ? 'Kamu (Peringkatmu)' : playerLabel}
          </span>
        </div>
        <div className={styles.rankRightSection}>
          <span className={styles.score}>
            {(player.score ?? 0).toLocaleString('id-ID')} <span className={styles.poinLabel}>Poin</span>
          </span>
        </div>
      </div>
    );
  };

  const myUid = currentUser?.uid;
  const myIndex = myUid ? ranks.findIndex((p) => (p.uid || p.id) === myUid) : -1;
  const top3 = ranks.slice(0, 3);
  const top4To10 = ranks.slice(3, 10);

  // Jika posisi user di luar top 10, tampilkan baris pribadinya setelah peringkat 10
  const showPrivateSelfRow =
    Boolean(myUid) &&
    (myIndex >= 10 || (myIndex === -1 && ranks.length >= 10));
  const privateSelfPlayer =
    myIndex >= 10
      ? ranks[myIndex]
      : {
          uid: myUid,
          name: currentUser?.name || currentUser?.displayName || 'Kamu',
          username: currentUser?.username || currentUser?.name || 'Kamu',
          photoURL: currentUser?.photoURL || null,
          score: currentUser?.score ?? 0,
        };
  const privateSelfRankLabel = myIndex >= 10 ? myIndex + 1 : '100+';

  // Urutan visual podium: Juara 2 (kiri), Juara 1 (tengah), Juara 3 (kanan)
  const podiumOrder = [
    top3[1] && { player: top3[1], originalRank: 2, positionClass: styles.silverPodium, delay: '0.12s' },
    top3[0] && { player: top3[0], originalRank: 1, positionClass: styles.goldPodium, delay: '0s' },
    top3[2] && { player: top3[2], originalRank: 3, positionClass: styles.bronzePodium, delay: '0.18s' }
  ].filter(Boolean);

  const hasData = ranks.length > 0;

  return (
    <div className={styles.leaderboardContainer}>
      {/* Bagian Atas Sticky: Judul + Podium Top 3 */}
      <div className={styles.stickyTopSection}>
        <header className={styles.headerArea}>
          <h1 className={styles.title}>Papan Peringkat</h1>
          <p className={styles.description}>Uji keahlian otakmu bersama jawara sekolah lainnya!</p>
        </header>

        {hasData && (
          <div className={styles.podiumContainer}>
            {podiumOrder.map(({ player, originalRank, positionClass, delay }) => {
              const isMe = (player.uid || player.id) === myUid;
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
                      {(player.score ?? 0).toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className={styles.podiumBase}>
                    <span className={styles.podiumNumber}>{originalRank}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Area Scroll Bawah: Peringkat 4–10 + Posisi Pribadi (jika di luar Top 10) */}
      <div className={styles.rankScrollArea}>
        {loading && ranks.length === 0 ? (
          <LeaderboardSkeleton />
        ) : error && ranks.length === 0 ? (
          <div className={styles.errorText}>{error}</div>
        ) : ranks.length === 0 ? (
          <div className={styles.errorText}>Belum ada kompetitor aktif.</div>
        ) : (
          <div className={styles.rankList}>
            {top4To10.map((player, index) => {
              const actualRank = index + 4;
              const isCurrentUser = (player.uid || player.id) === myUid;
              return renderRankRow(player, actualRank, isCurrentUser, index);
            })}

            {showPrivateSelfRow && (
              <>
                <div className={styles.privateRankDivider} aria-hidden="true">
                  <span className={styles.dividerDot} />
                  <span className={styles.dividerDot} />
                  <span className={styles.dividerDot} />
                </div>
                <div className={styles.privateRankCaption}>Peringkatmu saat ini (hanya terlihat olehmu)</div>
                {renderRankRow(privateSelfPlayer, privateSelfRankLabel, true, top4To10.length)}
              </>
            )}
          </div>
        )}
      </div>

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
