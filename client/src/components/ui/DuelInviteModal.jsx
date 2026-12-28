// client/src/components/ui/DuelInviteModal.jsx
// Pop-up card undangan duel 1v1 real-time (ringkas, tombol Terima & Tolak + 5 alasan penolakan).
// Mendengarkan Socket.IO dan Firestore `duelInvites` sekaligus agar undangan tetap masuk cepat.

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaBolt, FaCheck, FaXmark, FaCircleUser } from 'react-icons/fa6';
import { useSocket } from '../../contexts/SocketContext';
import { useAuth } from '../../contexts/AuthContext';
import {
  clearDuelInviteInFirestore,
  recordDuelInviteDeclineInFirestore,
  subscribeDuelInvites,
} from '../../services/duelRoomService';
import styles from './DuelInviteModal.module.css';

const DECLINE_REASONS = [
  'Lagi sibuk',
  'Mau belajar dulu',
  'Bentar lagi off',
  'Lagi main',
  'Lain kali ya',
];

const DuelInviteModal = () => {
  const { socket } = useSocket() || {};
  const { currentUser } = useAuth();
  const navigate = useNavigate();

  const [invite, setInvite] = useState(null);
  const [showReasons, setShowReasons] = useState(false);

  // Listener Socket.IO real-time
  useEffect(() => {
    if (!socket || !currentUser?.uid) return undefined;

    const handleInviteReceived = (payload) => {
      if (!payload?.roomId || !payload?.senderUid) return;
      if (payload.senderUid === currentUser.uid) return;
      setInvite(payload);
      setShowReasons(false);
    };

    const handleInviteCancelled = (payload) => {
      setInvite((prev) => (prev && prev.roomId === payload?.roomId ? null : prev));
    };

    socket.on('duel_invite_received', handleInviteReceived);
    socket.on('duel_invite_cancelled', handleInviteCancelled);
    return () => {
      socket.off('duel_invite_received', handleInviteReceived);
      socket.off('duel_invite_cancelled', handleInviteCancelled);
    };
  }, [socket, currentUser?.uid]);

  // Listener Firestore backup agar undangan tetap muncul meski socket baru reconnect
  useEffect(() => {
    if (!currentUser?.uid) return undefined;
    const unsub = subscribeDuelInvites(currentUser.uid, (items) => {
      if (!items.length) return;
      const latest = items[0];
      if (!latest?.roomId || latest.senderUid === currentUser.uid) return;
      setInvite((prev) => {
        if (prev && prev.roomId === latest.roomId) return prev;
        setShowReasons(false);
        return latest;
      });
    });
    return () => unsub();
  }, [currentUser?.uid]);

  if (!invite) return null;

  const handleAccept = () => {
    const roomId = String(invite.roomId).toUpperCase();
    clearDuelInviteInFirestore(currentUser?.uid, roomId);
    setInvite(null);
    setShowReasons(false);
    navigate(`/contest/1v1/lobby/${roomId}`);
  };

  const handleDeclineWithReason = (reason) => {
    const roomId = String(invite.roomId || '').toUpperCase();
    if (socket && currentUser?.uid) {
      socket.emit('duel_invite_decline', {
        roomId,
        senderUid: invite.senderUid,
        declinerUid: currentUser.uid,
        declinerName: currentUser.username || currentUser.name || 'Teman',
        reason,
      });
    }
    if (currentUser?.uid) {
      recordDuelInviteDeclineInFirestore({
        roomId,
        declinerUid: currentUser.uid,
        declinerName: currentUser.username || currentUser.name || 'Teman',
        reason,
      });
      clearDuelInviteInFirestore(currentUser.uid, roomId);
    }
    setInvite(null);
    setShowReasons(false);
  };

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Undangan duel 1v1">
      <div className={styles.card}>
        <div className={styles.topRow}>
          <div className={styles.avatar}>
            {invite.senderPhoto ? (
              <img src={invite.senderPhoto} alt={invite.senderName || 'Pengundang'} />
            ) : (
              <FaCircleUser aria-hidden="true" />
            )}
          </div>
          <div className={styles.meta}>
            <span className={styles.eyebrow}>
              <FaBolt aria-hidden="true" /> Undangan Duel 1v1
            </span>
            <h4 className={styles.senderName}>{invite.senderName || 'Teman'}</h4>
            <p className={styles.details}>
              {invite.subjectName || invite.subject || 'Quiz'} · {invite.levelLabel || 'Semua'} ·{' '}
              {invite.mode === 'rebutan' ? 'Rebutan' : 'Cepat-Cepatan'} · {invite.questionCount || 5} Soal
            </p>
          </div>
        </div>

        {!showReasons ? (
          <div className={styles.actionsRow}>
            <button
              type="button"
              className={styles.declineBtn}
              onClick={() => setShowReasons(true)}
            >
              <FaXmark aria-hidden="true" />
              <span>Tolak</span>
            </button>
            <button type="button" className={styles.acceptBtn} onClick={handleAccept}>
              <FaCheck aria-hidden="true" />
              <span>Terima</span>
            </button>
          </div>
        ) : (
          <div className={styles.reasonsBox}>
            <div className={styles.reasonsHeader}>
              <span>Pilih alasan menolak:</span>
              <button
                type="button"
                className={styles.backMiniBtn}
                onClick={() => setShowReasons(false)}
              >
                Kembali
              </button>
            </div>
            <div className={styles.reasonsList}>
              {DECLINE_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  className={styles.reasonBtn}
                  onClick={() => handleDeclineWithReason(reason)}
                >
                  {reason}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default DuelInviteModal;
