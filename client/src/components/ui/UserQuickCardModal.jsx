// client/src/components/ui/UserQuickCardModal.jsx
// Pop-up card ringkas detail pengguna (Chat & Leaderboard) + modal konfirmasi unfollow mutual.
// Demi privasi, card ini tidak pernah menampilkan email atau informasi akun sensitif lainnya.

import React, { useEffect } from 'react';
import {
  FaXmark,
  FaMagnifyingGlass,
  FaUserPlus,
  FaUserCheck,
  FaMessage,
  FaTrophy,
  FaFire,
  FaLayerGroup,
  FaHeart,
  FaCircleUser,
  FaTriangleExclamation,
} from 'react-icons/fa6';
import UsernameDisplay from './UsernameDisplay';
import styles from './UserQuickCardModal.module.css';

export const ConfirmUnfollowModal = ({
  isOpen,
  targetUser,
  busy = false,
  onCancel,
  onConfirm,
}) => {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape' && !busy) onCancel?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, busy, onCancel]);

  if (!isOpen || !targetUser) return null;

  const displayLabel = targetUser.username
    ? `@${targetUser.username}`
    : targetUser.name || 'pengguna ini';

  return (
    <div
      className={styles.confirmOverlay}
      role="dialog"
      aria-modal="true"
      aria-label="Konfirmasi berhenti mengikuti"
      onClick={() => !busy && onCancel?.()}
    >
      <div className={styles.confirmCard} onClick={(e) => e.stopPropagation()}>
        <span className={styles.confirmIconWrap}>
          <FaTriangleExclamation aria-hidden="true" />
        </span>
        <h3 className={styles.confirmTitle}>Berhenti Mengikuti?</h3>
        <p className={styles.confirmDesc}>
          Anda dan <strong>{displayLabel}</strong> sudah saling follow. Jika berhenti mengikuti,{' '}
          {displayLabel} akan dihapus dari daftar teman Anda.
        </p>
        <div className={styles.confirmActions}>
          <button
            type="button"
            className={styles.confirmCancelBtn}
            onClick={onCancel}
            disabled={busy}
          >
            Batal
          </button>
          <button
            type="button"
            className={styles.confirmDangerBtn}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Memproses...' : 'Ya, Batal Ikuti'}
          </button>
        </div>
      </div>
    </div>
  );
};

const UserQuickCardModal = ({
  user,
  isSelf = false,
  isFollowing = false,
  isFollower = false,
  busy = false,
  onClose,
  onViewProfile,
  onToggleFollow,
  onOpenChat,
}) => {
  useEffect(() => {
    if (!user) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [user, onClose]);

  if (!user) return null;

  const isMutual = Boolean(isFollowing && isFollower);
  const displayName = user.name || user.username || 'Siswa QuizPride';
  const displayUsername = user.username || 'pelajar';
  const score = Number(user.score ?? 0);
  const streak = Number(user.streak ?? 0);
  const level = Number(user.level ?? 1);
  const likes =
    typeof user.likes === 'number' && Number.isFinite(user.likes)
      ? Math.max(0, Math.floor(user.likes))
      : 0;

  let statusLabel = '';
  if (!isSelf) {
    if (isMutual) statusLabel = 'Saling Follow';
    else if (isFollower) statusLabel = 'Mengikuti Anda';
    else if (isFollowing) statusLabel = 'Menunggu follback';
  }

  const followTitle = isFollowing
    ? 'Batal mengikuti'
    : isFollower
      ? 'Follback pengguna ini'
      : 'Ikuti pengguna ini';

  const followText = isFollowing ? 'Mengikuti' : isFollower ? 'Follback' : 'Ikuti';

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label={`Detail profil ${displayName}`}
      onClick={onClose}
    >
      <div className={styles.card} onClick={(e) => e.stopPropagation()}>
        <div className={styles.banner} aria-hidden="true" />
        <button
          type="button"
          className={styles.closeBtn}
          onClick={onClose}
          aria-label="Tutup kartu profil"
        >
          <FaXmark aria-hidden="true" />
        </button>

        <div className={styles.body}>
          <div className={styles.avatarWrap}>
            {user.photoURL ? (
              <img src={user.photoURL} alt={displayName} className={styles.avatar} />
            ) : (
              <span className={styles.avatarFallback}>
                <FaCircleUser aria-hidden="true" />
              </span>
            )}
          </div>

          <h3 className={styles.name}>{displayName}</h3>
          <p className={styles.username}>
            <UsernameDisplay text={displayUsername} prefix="@" maxWidth="170px" />
          </p>
          {statusLabel && <span className={styles.statusText}>{statusLabel}</span>}

          <div className={styles.statsRow}>
            <div className={styles.statItem}>
              <FaTrophy className={styles.statIcon} aria-hidden="true" />
              <strong>{score.toLocaleString('id-ID')}</strong>
              <span>Score</span>
            </div>
            <div className={styles.statItem}>
              <FaLayerGroup className={styles.statIcon} aria-hidden="true" />
              <strong>Lv. {level}</strong>
              <span>Level</span>
            </div>
            <div className={styles.statItem}>
              <FaFire className={styles.statIcon} aria-hidden="true" />
              <strong>{streak}</strong>
              <span>Streak</span>
            </div>
            <div className={styles.statItem}>
              <FaHeart className={styles.statIcon} aria-hidden="true" />
              <strong>{likes.toLocaleString('id-ID')}</strong>
              <span>Like</span>
            </div>
          </div>

          <div className={styles.actionRow}>
            {/* 1. Kaca pembesar untuk melihat halaman profil lengkap */}
            <button
              type="button"
              className={styles.actionBtn}
              onClick={() => onViewProfile?.(user)}
              title="Lihat profil lengkap"
              aria-label="Lihat profil lengkap"
            >
              <FaMagnifyingGlass aria-hidden="true" />
              <span>Profil</span>
            </button>

            {/* 2. Ikuti / Follback / Mengikuti (batal) — disembunyikan untuk akun sendiri */}
            {!isSelf && (
              <button
                type="button"
                className={`${styles.actionBtn} ${
                  isFollowing ? styles.actionBtnMuted : styles.actionBtnPrimary
                }`}
                onClick={() => onToggleFollow?.(user)}
                disabled={busy}
                title={followTitle}
                aria-label={followTitle}
              >
                {isFollowing ? (
                  <FaUserCheck aria-hidden="true" />
                ) : (
                  <FaUserPlus aria-hidden="true" />
                )}
                <span>{busy ? '...' : followText}</span>
              </button>
            )}

            {/* 3. Tombol Chat — HANYA muncul jika sudah berteman (saling follow) */}
            {!isSelf && isMutual && (
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.actionBtnPrimary}`}
                onClick={() => onOpenChat?.(user)}
                title="Mulai obrolan pribadi"
                aria-label="Mulai obrolan pribadi"
              >
                <FaMessage aria-hidden="true" />
                <span>Chat</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default UserQuickCardModal;
