// client/src/pages/QuizLobby.jsx
// Menu, Lobby, dan Arena Duel 1v1 real-time (Create Match / Join Match)
// dengan undangan teman mutual online, 2 mode (Rebutan Soal / Cepat-Cepatan),
// input custom (Numpad/Keyboard tanpa keyboard HP), auto-pause lag & deteksi AFK via Socket.IO.

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useNavigate, useOutletContext } from 'react-router-dom';
import { collection, onSnapshot } from 'firebase/firestore';
import { toast } from 'react-hot-toast';
import {
  FaArrowLeft,
  FaBolt,
  FaCopy,
  FaCheck,
  FaHourglassHalf,
  FaGamepad,
  FaUserPlus,
  FaTrophy,
  FaCircleUser,
  FaPause,
  FaStopwatch,
  FaMinus,
  FaPlus,
} from 'react-icons/fa6';
import { db } from '../config/firebaseConfig';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { ADMIN_LEVEL_OPTIONS, getAdminLevelLabel } from '../constants/learningLevel';
import {
  fetchAvailableDuelSubjects,
  fetchDuelQuestionsForMatch,
} from '../services/duelQuestionService';
import RichMathContent from '../components/ui/RichMathContent';
import CustomAnswerInput from '../components/ui/CustomAnswerInput';
import ConfirmExitModal from '../components/ui/ConfirmExitModal';
import styles from './QuizLobby.module.css';

const QUESTION_COUNT_MIN = 5;
const QUESTION_COUNT_MAX = 10;

const QuizLobby = () => {
  const { currentUser } = useAuth();
  const { socket, onlineUserIds = [], setNotifSuppressed } = useSocket() || {};
  const { lobbyId } = useParams();
  const navigate = useNavigate();
  const outletContext = useOutletContext() || {};
  const { setHideBottomNav } = outletContext;

  const [menuTab, setMenuTab] = useState('create'); // 'create' | 'join'
  const [subjectsList, setSubjectsList] = useState([
    { id: 'MTK', name: 'Matematika' },
    { id: 'IPA', name: 'IPA (Sains)' },
    { id: 'IPS', name: 'IPS (Sosial)' },
    { id: 'EN', name: 'Bahasa Inggris' },
    { id: 'ID', name: 'Bahasa Indonesia' },
  ]);
  const [selectedLevel, setSelectedLevel] = useState('eksplorasi');
  const [selectedSubject, setSelectedSubject] = useState('MTK');
  const [questionCount, setQuestionCount] = useState(5);
  const [selectedMode, setSelectedMode] = useState('rebutan'); // 'rebutan' | 'cepat'
  const [inputRoomCode, setInputRoomCode] = useState('');

  const [lobbyData, setLobbyData] = useState(null);
  const [startingMatch, setStartingMatch] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // State undangan teman mutual online
  const [allUsers, setAllUsers] = useState([]);
  const [followersList, setFollowersList] = useState([]);
  const [followingList, setFollowingList] = useState([]);
  const [inviteStatusByUid, setInviteStatusByUid] = useState({}); // { [uid]: { status, reason } }

  const hasRequestedStatus = useRef(false);
  const roomCodeUpper = lobbyId ? lobbyId.trim().toUpperCase() : '';
  const isInsideLobby = Boolean(roomCodeUpper);
  const match = lobbyData?.match || null;
  const isMatchActive = match && (match.status === 'playing' || match.status === 'paused');

  // Sembunyikan bottom nav & matikan notifikasi saat berada di ruang duel aktif
  useEffect(() => {
    setNotifSuppressed?.(isInsideLobby);
    setHideBottomNav?.(Boolean(isMatchActive));
    return () => {
      setNotifSuppressed?.(false);
      setHideBottomNav?.(false);
    };
  }, [isInsideLobby, isMatchActive, setNotifSuppressed, setHideBottomNav]);

  // Ambil daftar mapel dari koleksi quiz Firestore
  useEffect(() => {
    let active = true;
    fetchAvailableDuelSubjects().then((list) => {
      if (!active || !list.length) return;
      setSubjectsList(list);
      setSelectedSubject((prev) => (list.some((s) => s.id === prev) ? prev : list[0].id));
    });
    return () => {
      active = false;
    };
  }, []);

  // Pantau pengguna & relasi mutual follow untuk fitur Undang Teman Online
  useEffect(() => {
    if (!currentUser?.uid || !isInsideLobby) return undefined;
    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        setAllUsers(snap.docs.map((d) => ({ uid: d.id, ...d.data() })));
      },
      () => {}
    );
    const unsubFollowers = onSnapshot(
      collection(db, 'users', currentUser.uid, 'followers'),
      (snap) => {
        setFollowersList(snap.docs.map((d) => ({ uid: d.id, ...d.data() })));
      },
      () => {}
    );
    const unsubFollowing = onSnapshot(
      collection(db, 'users', currentUser.uid, 'following'),
      (snap) => {
        setFollowingList(snap.docs.map((d) => ({ uid: d.id, ...d.data() })));
      },
      () => {}
    );
    return () => {
      unsubUsers();
      unsubFollowers();
      unsubFollowing();
    };
  }, [currentUser?.uid, isInsideLobby]);

  const onlineMutualFriends = useMemo(() => {
    if (!currentUser?.uid) return [];
    const followerSet = new Set(followersList.map((f) => f.uid || f.id).filter(Boolean));
    const followingSet = new Set(followingList.map((f) => f.uid || f.id).filter(Boolean));
    const onlineSet = new Set(onlineUserIds);
    return allUsers.filter(
      (u) =>
        u.uid &&
        u.uid !== currentUser.uid &&
        followerSet.has(u.uid) &&
        followingSet.has(u.uid) &&
        onlineSet.has(u.uid)
    );
  }, [allUsers, followersList, followingList, onlineUserIds, currentUser?.uid]);

  // Timer lokal ringan untuk tampilan countdown detik (server tetap authoritative)
  useEffect(() => {
    if (!isMatchActive) return undefined;
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [isMatchActive]);

  // Heartbeat real-time 2 detik + visibilitychange untuk auto-pause lag/AFK
  useEffect(() => {
    if (!socket || !currentUser?.uid || !roomCodeUpper || !isMatchActive) return undefined;

    const sendHeartbeat = () => {
      socket.emit('duel_heartbeat', {
        roomId: roomCodeUpper,
        uid: currentUser.uid,
        visible: document.visibilityState === 'visible',
      });
    };

    sendHeartbeat();
    const hbInterval = window.setInterval(sendHeartbeat, 2000);
    document.addEventListener('visibilitychange', sendHeartbeat);

    return () => {
      window.clearInterval(hbInterval);
      document.removeEventListener('visibilitychange', sendHeartbeat);
    };
  }, [socket, currentUser?.uid, roomCodeUpper, isMatchActive]);

  // Listener Socket.IO real-time
  useEffect(() => {
    if (!socket) return undefined;

    const handleRoomCreated = ({ roomId, lobby }) => {
      if (lobby) setLobbyData(lobby);
      toast.success('Room duel siap!');
      navigate(`/contest/1v1/lobby/${roomId}`);
    };

    const handleRoomUpdated = (data) => {
      setLobbyData(data);
    };

    const handleDuelState = (data) => {
      setLobbyData(data);
    };

    const handleGameStarted = (data) => {
      setStartingMatch(false);
      setLobbyData(data);
      toast.success('Duel dimulai!');
    };

    const handleJoinError = ({ message }) => {
      toast.error(message || 'Gagal bergabung ke room.');
      setLobbyData(null);
      navigate('/contest/1v1');
    };

    const handleDuelError = ({ message }) => {
      setStartingMatch(false);
      toast.error(message || 'Gagal memulai duel.');
    };

    const handleChallengerJoined = ({ message }) => {
      toast.success(message || 'Lawan bergabung!');
    };

    const handleChallengerLeft = ({ message }) => {
      toast.error(message || 'Lawan keluar dari lobby.');
    };

    const handlePlayerLeft = ({ message }) => {
      toast.error(message || 'Host membubarkan room.');
      setLobbyData(null);
      navigate('/contest/1v1');
    };

    const handleInviteFeedback = ({ recipientUid, status, message }) => {
      if (status === 'sent') {
        setInviteStatusByUid((prev) => ({
          ...prev,
          [recipientUid]: { status: 'sent', reason: '' },
        }));
        toast.success(message || 'Undangan terkirim.');
      } else {
        toast.error(message || 'Teman sedang offline.');
      }
    };

    const handleInviteDeclined = ({ declinerUid, declinerName, reason }) => {
      setInviteStatusByUid((prev) => ({
        ...prev,
        [declinerUid]: { status: 'declined', reason: reason || 'Lain kali ya' },
      }));
      toast(`${declinerName || 'Teman'} menolak: ${reason || 'Lain kali ya'}`, {
        icon: '💬',
        duration: 4200,
      });
    };

    socket.on('room_created', handleRoomCreated);
    socket.on('room_updated', handleRoomUpdated);
    socket.on('duel_state_update', handleDuelState);
    socket.on('game_started_broadcast', handleGameStarted);
    socket.on('join_error', handleJoinError);
    socket.on('duel_error', handleDuelError);
    socket.on('challenger_joined_toast', handleChallengerJoined);
    socket.on('challenger_left_notification', handleChallengerLeft);
    socket.on('player_left_broadcast', handlePlayerLeft);
    socket.on('duel_invite_feedback', handleInviteFeedback);
    socket.on('duel_invite_declined', handleInviteDeclined);

    return () => {
      socket.off('room_created', handleRoomCreated);
      socket.off('room_updated', handleRoomUpdated);
      socket.off('duel_state_update', handleDuelState);
      socket.off('game_started_broadcast', handleGameStarted);
      socket.off('join_error', handleJoinError);
      socket.off('duel_error', handleDuelError);
      socket.off('challenger_joined_toast', handleChallengerJoined);
      socket.off('challenger_left_notification', handleChallengerLeft);
      socket.off('player_left_broadcast', handlePlayerLeft);
      socket.off('duel_invite_feedback', handleInviteFeedback);
      socket.off('duel_invite_declined', handleInviteDeclined);
    };
  }, [socket, navigate]);

  // Sinkronisasi room saat masuk URL `/contest/1v1/lobby/:lobbyId`
  useEffect(() => {
    if (!socket || !currentUser?.uid) return;
    if (roomCodeUpper) {
      if (!hasRequestedStatus.current) {
        socket.emit('get_room_status', {
          roomId: roomCodeUpper,
          uid: currentUser.uid,
          name: currentUser.username || currentUser.name || 'Pemain',
          photoURL: currentUser.photoURL || '',
        });
        hasRequestedStatus.current = true;
      }
    } else {
      setLobbyData(null);
      setInviteStatusByUid({});
      hasRequestedStatus.current = false;
    }
  }, [socket, roomCodeUpper, currentUser]);

  const handleCreateRoom = () => {
    if (!currentUser?.uid) return toast.error('Silakan login terlebih dahulu.');
    if (!socket) return toast.error('Koneksi real-time belum siap.');
    const subInfo = subjectsList.find((s) => s.id === selectedSubject);
    socket.emit('create_room', {
      uid: currentUser.uid,
      name: currentUser.username || currentUser.name || 'Host',
      photoURL: currentUser.photoURL || '',
      subject: selectedSubject,
      subjectName: subInfo?.name || selectedSubject,
      level: selectedLevel,
      levelLabel: getAdminLevelLabel(selectedLevel),
      mode: selectedMode,
      questionCount,
    });
  };

  const handleJoinRoom = () => {
    const cleanCode = inputRoomCode.trim().toUpperCase();
    if (cleanCode.length < 4) return toast.error('Masukkan kode room yang valid.');
    if (!currentUser?.uid) return toast.error('Silakan login terlebih dahulu.');
    if (!socket) return toast.error('Koneksi real-time belum siap.');

    hasRequestedStatus.current = true;
    navigate(`/contest/1v1/lobby/${cleanCode}`);
    socket.emit('join_room', {
      roomId: cleanCode,
      uid: currentUser.uid,
      name: currentUser.username || currentUser.name || 'Penantang',
      photoURL: currentUser.photoURL || '',
    });
  };

  const handleInviteFriend = (friend) => {
    if (!socket || !currentUser?.uid || !roomCodeUpper || !friend?.uid) return;
    socket.emit('duel_invite_send', {
      roomId: roomCodeUpper,
      senderUid: currentUser.uid,
      senderName: currentUser.username || currentUser.name || 'Host',
      senderPhoto: currentUser.photoURL || '',
      recipientUid: friend.uid,
    });
  };

  const handleCopyLink = () => {
    if (!roomCodeUpper) return;
    const url = `${window.location.origin}/contest/1v1/lobby/${roomCodeUpper}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    toast.success('Link room berhasil disalin!');
  };

  const handleStartMatch = async () => {
    if (!lobbyData?.challenger) {
      return toast.error('Tunggu lawan bergabung dulu.');
    }
    if (!socket || !currentUser?.uid) return;

    setStartingMatch(true);
    try {
      const questions = await fetchDuelQuestionsForMatch({
        mapelId: lobbyData.subject,
        level: lobbyData.level,
        count: lobbyData.questionCount || 5,
      });
      socket.emit('start_game_trigger', {
        roomId: roomCodeUpper,
        uid: currentUser.uid,
        questions,
      });
    } catch (error) {
      setStartingMatch(false);
      toast.error(error?.message || 'Gagal mengambil soal dari Firestore.');
    }
  };

  const handleBuzz = useCallback(() => {
    if (!socket || !currentUser?.uid || !roomCodeUpper || !match) return;
    socket.emit('duel_buzz', {
      roomId: roomCodeUpper,
      uid: currentUser.uid,
      questionIndex: match.currentIndex,
    });
  }, [socket, currentUser?.uid, roomCodeUpper, match]);

  const handleSubmitAnswer = useCallback(
    (answerText) => {
      if (!socket || !currentUser?.uid || !roomCodeUpper || !match) return;
      socket.emit('duel_submit_answer', {
        roomId: roomCodeUpper,
        uid: currentUser.uid,
        questionIndex: match.currentIndex,
        answerText,
      });
    },
    [socket, currentUser?.uid, roomCodeUpper, match]
  );

  const handleConfirmExit = () => {
    setShowExitModal(false);
    const isHost = lobbyData?.host?.uid === currentUser?.uid;
    if (socket && roomCodeUpper) {
      if (isHost) {
        socket.emit('host_leave_room', { roomId: roomCodeUpper });
      } else {
        socket.emit('challenger_leave_room', { roomId: roomCodeUpper });
      }
    }
    setLobbyData(null);
    navigate('/contest/1v1');
  };

  const renderAvatar = (player, fallbackChar) => (
    <div className={styles.avatarBox}>
      {player?.photoURL ? (
        <img src={player.photoURL} alt={player.name || 'Pemain'} />
      ) : (
        <span className={styles.avatarFallback}>
          {(player?.name || fallbackChar || 'P').charAt(0).toUpperCase()}
        </span>
      )}
    </div>
  );

  // ==================== 1. HASIL AKHIR DUEL ====================
  if (isInsideLobby && match && match.status === 'finished') {
    const myUid = currentUser?.uid;
    const host = lobbyData.host;
    const chal = lobbyData.challenger;
    const myScore = Number(match.scores?.[myUid] || 0);
    const opponent = host?.uid === myUid ? chal : host;
    const oppScore = Number(match.scores?.[opponent?.uid] || 0);
    const didWin = !match.isDraw && match.winnerUid === myUid;
    const isDraw = Boolean(match.isDraw);

    return (
      <div className={styles.page}>
        <div className={styles.resultCard}>
          <div className={`${styles.resultTrophy} ${didWin ? styles.winGlow : isDraw ? styles.drawGlow : styles.loseGlow}`}>
            <FaTrophy aria-hidden="true" />
          </div>
          <h2 className={styles.resultTitle}>
            {isDraw ? 'Seri!' : didWin ? 'Kamu Menang!' : 'Tetap Semangat!'}
          </h2>
          {match.forfeitByUid && (
            <p className={styles.resultSubtitle}>
              {match.forfeitByUid === myUid
                ? 'Pertandingan dihentikan karena koneksi/AFK.'
                : 'Lawan keluar atau AFK terlalu lama.'}
            </p>
          )}
          <div className={styles.finalScoresRow}>
            <div className={styles.finalPlayerCol}>
              {renderAvatar(host?.uid === myUid ? host : chal, 'K')}
              <span className={styles.finalName}>Kamu</span>
              <strong className={styles.finalScore}>{myScore}</strong>
              <span className={styles.finalStat}>
                {match.correctCounts?.[myUid] || 0} benar · {match.wrongCounts?.[myUid] || 0} salah
              </span>
            </div>
            <span className={styles.finalVs}>VS</span>
            <div className={styles.finalPlayerCol}>
              {renderAvatar(opponent, 'L')}
              <span className={styles.finalName}>{opponent?.name || 'Lawan'}</span>
              <strong className={styles.finalScore}>{oppScore}</strong>
              <span className={styles.finalStat}>
                {match.correctCounts?.[opponent?.uid] || 0} benar · {match.wrongCounts?.[opponent?.uid] || 0} salah
              </span>
            </div>
          </div>
          <div className={styles.resultActions}>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => navigate('/dashboard')}
            >
              Beranda
            </button>
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={() => {
                setLobbyData(null);
                navigate('/contest/1v1');
              }}
            >
              Main Lagi
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== 2. ARENA DUEL AKTIF (PLAYING / PAUSED) ====================
  if (isInsideLobby && match && (match.status === 'playing' || match.status === 'paused')) {
    const myUid = currentUser?.uid;
    const host = lobbyData.host;
    const chal = lobbyData.challenger;
    const me = host?.uid === myUid ? host : chal;
    const opp = host?.uid === myUid ? chal : host;
    const currentQ = match.currentQuestion;
    const isRebutan = lobbyData.mode === 'rebutan';
    const isPaused = match.status === 'paused';
    const myBuzz = match.buzzedByUid === myUid;
    const alreadyAttempted = match.attemptedUids?.includes(myUid);
    const alreadyAnswered = Boolean(match.answeredUids?.includes(myUid));

    const roundSecondsLeft = match.roundEndsAt
      ? Math.max(0, Math.ceil((match.roundEndsAt - nowMs) / 1000))
      : null;
    const pauseSecondsLeft = match.pauseDeadlineAt
      ? Math.max(0, Math.ceil((match.pauseDeadlineAt - nowMs) / 1000))
      : null;

    const myScore = Number(match.scores?.[myUid] || 0);
    const oppScore = Number(match.scores?.[opp?.uid] || 0);
    const showInput =
      match.roundPhase !== 'reveal' &&
      (isRebutan ? match.roundPhase === 'buzzed' && myBuzz : match.roundPhase === 'open' && !alreadyAnswered);

    return (
      <div className={styles.arenaPage}>
        {/* Top bar */}
        <div className={styles.arenaTopBar}>
          <button
            type="button"
            className={styles.backIconBtn}
            onClick={() => setShowExitModal(true)}
            aria-label="Keluar dari duel"
          >
            <FaArrowLeft aria-hidden="true" />
          </button>
          <div className={styles.arenaProgress}>
            <span>
              Soal {match.currentIndex + 1}/{match.totalQuestions}
            </span>
            <small>{isRebutan ? 'Rebutan (+10 / -5)' : 'Cepat-Cepatan (+10 / -5)'}</small>
          </div>
          {roundSecondsLeft !== null ? (
            <span className={`${styles.timerChip} ${roundSecondsLeft <= 5 ? styles.timerDanger : ''}`}>
              <FaStopwatch aria-hidden="true" /> {roundSecondsLeft}d
            </span>
          ) : (
            <span className={styles.timerChipMuted}>
              <FaBolt aria-hidden="true" /> Live
            </span>
          )}
        </div>

        {/* Live Scoreboard */}
        <div className={styles.scoreboard}>
          <div className={styles.scorePlayer}>
            {renderAvatar(me, 'K')}
            <div className={styles.scoreMeta}>
              <span className={styles.scoreName}>Kamu</span>
              <strong className={styles.scorePoints}>{myScore} poin</strong>
            </div>
          </div>
          <span className={styles.scoreDivider}>VS</span>
          <div className={`${styles.scorePlayer} ${styles.scorePlayerRight}`}>
            <div className={`${styles.scoreMeta} ${styles.scoreMetaRight}`}>
              <span className={styles.scoreName}>{opp?.name || 'Lawan'}</span>
              <strong className={styles.scorePoints}>{oppScore} poin</strong>
            </div>
            {renderAvatar(opp, 'L')}
          </div>
        </div>

        {/* Soal Card */}
        <div className={styles.questionCard}>
          <div className={styles.questionMetaRow}>
            <span>{lobbyData.subjectName || lobbyData.subject}</span>
            <span>
              {currentQ?.inputType === 'numpad'
                ? 'Input Angka'
                : currentQ?.inputType === 'keyboard'
                  ? 'Input Teks'
                  : 'Pilihan'}
            </span>
          </div>
          <div className={styles.questionBody}>
            <RichMathContent content={currentQ?.question || ''} />
          </div>
        </div>

        {/* Reveal hasil ronde */}
        {match.roundPhase === 'reveal' && match.lastReveal && (
          <div className={styles.revealCard}>
            <div className={styles.revealTitle}>{match.lastReveal.reason}</div>
            <div className={styles.revealAnswer}>
              Jawaban benar: <strong>{match.lastReveal.correctAnswer}</strong>
            </div>
            <div className={styles.revealPlayers}>
              {[me, opp].filter(Boolean).map((p) => {
                const entry = match.lastReveal.answers?.[p.uid];
                if (!entry) return null;
                return (
                  <div
                    key={p.uid}
                    className={`${styles.revealRow} ${entry.isCorrect ? styles.revealOk : styles.revealBad}`}
                  >
                    <span>{p.uid === myUid ? 'Kamu' : p.name}: {entry.answer}</span>
                    <strong>{entry.delta > 0 ? `+${entry.delta}` : entry.delta}</strong>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Mode Rebutan: tombol Rebut atau status menunggu */}
        {match.roundPhase !== 'reveal' && isRebutan && !showInput && (
          <div className={styles.buzzZone}>
            {match.roundPhase === 'open' && !alreadyAttempted ? (
              <button
                type="button"
                className={styles.buzzButton}
                disabled={isPaused}
                onClick={handleBuzz}
              >
                <FaBolt aria-hidden="true" />
                <span>REBUT SOAL!</span>
              </button>
            ) : (
              <div className={styles.waitingStrip}>
                <FaHourglassHalf className={styles.spinIcon} aria-hidden="true" />
                <span>
                  {match.buzzedByName
                    ? `${match.buzzedByName} sedang menjawab...`
                    : 'Menunggu ronde berikutnya...'}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Mode Cepat-Cepatan: menunggu lawan bila sudah jawab */}
        {match.roundPhase !== 'reveal' && !isRebutan && alreadyAnswered && (
          <div className={styles.waitingStrip}>
            <FaCheck aria-hidden="true" />
            <span>Jawaban terkirim! Menunggu lawan...</span>
          </div>
        )}

        {/* Custom Input (Numpad / QWERTY / Choice — tanpa keyboard HP) */}
        {showInput && (
          <div className={styles.inputZone}>
            <CustomAnswerInput
              key={`${match.currentIndex}-${match.buzzedByUid || 'race'}`}
              inputType={currentQ?.inputType || 'keyboard'}
              options={currentQ?.options || []}
              disabled={isPaused}
              maxLength={Math.max(12, Math.min(24, (currentQ?.answerLength || 8) + 6))}
              onSubmit={handleSubmitAnswer}
            />
          </div>
        )}

        {/* Overlay Pause Real-time (Lag / AFK / Disconnect) */}
        {isPaused && (
          <div className={styles.pauseOverlay} role="alertdialog" aria-live="assertive">
            <div className={styles.pauseCard}>
              <div className={styles.pauseIcon}>
                <FaPause aria-hidden="true" />
              </div>
              <h3>Pertandingan Dijeda Sementara</h3>
              <p>
                <strong>{match.pausedByName || 'Pemain'}</strong> sedang{' '}
                {match.pauseReason === 'afk'
                  ? 'meninggalkan tab / AFK'
                  : match.pauseReason === 'disconnected'
                    ? 'terputus dari jaringan'
                    : 'mengalami lag koneksi'}
                . Begitu keduanya aktif kembali, duel langsung lanjut otomatis.
              </p>
              {pauseSecondsLeft !== null && (
                <span className={styles.pauseCountdown}>
                  Batas tunggu: {pauseSecondsLeft} detik
                </span>
              )}
            </div>
          </div>
        )}

        <ConfirmExitModal
          open={showExitModal}
          title="Keluar dari Duel?"
          message={
            lobbyData?.host?.uid === currentUser?.uid
              ? 'Keluar sebagai host akan membubarkan pertandingan.'
              : 'Keluar di tengah duel akan dianggap menyerah.'
          }
          confirmLabel="Ya, Keluar"
          cancelLabel="Lanjut Main"
          onConfirm={handleConfirmExit}
          onCancel={() => setShowExitModal(false)}
        />
      </div>
    );
  }

  // ==================== 3. LOBBY RUANG TUNGGU ====================
  if (isInsideLobby) {
    const isHost = lobbyData?.host?.uid === currentUser?.uid;

    return (
      <div className={styles.page}>
        <div className={styles.headerRow}>
          <button
            type="button"
            className={styles.backIconBtn}
            onClick={() => setShowExitModal(true)}
            aria-label="Kembali"
          >
            <FaArrowLeft aria-hidden="true" />
          </button>
          <div>
            <h1 className={styles.pageTitle}>Ruang Duel 1v1</h1>
            <p className={styles.pageSubtitle}>
              {lobbyData?.subjectName || selectedSubject} · {lobbyData?.levelLabel || 'Semua'} ·{' '}
              {lobbyData?.mode === 'rebutan' ? 'Rebutan' : 'Cepat-Cepatan'} · {lobbyData?.questionCount || 5} Soal
            </p>
          </div>
        </div>

        <button type="button" className={styles.codeCard} onClick={handleCopyLink}>
          <span className={styles.codeLabel}>KODE ROOM</span>
          <div className={styles.codeRow}>
            <strong className={styles.codeText}>{roomCodeUpper}</strong>
            <FaCopy aria-hidden="true" />
          </div>
          <span className={styles.codeHint}>Ketuk untuk menyalin link undangan</span>
        </button>

        <div className={styles.vsCard}>
          <div className={styles.vsSlot}>
            {renderAvatar(lobbyData?.host, 'H')}
            <span className={styles.slotRole}>HOST</span>
            <strong className={styles.slotName}>{lobbyData?.host?.name || 'Memuat...'}</strong>
          </div>
          <div className={styles.vsBadge}>VS</div>
          <div className={styles.vsSlot}>
            {lobbyData?.challenger ? (
              <>
                {renderAvatar(lobbyData.challenger, 'L')}
                <span className={styles.slotRole}>LAWAN</span>
                <strong className={styles.slotName}>{lobbyData.challenger.name}</strong>
              </>
            ) : (
              <div className={styles.emptySlot}>
                <FaHourglassHalf className={styles.spinIcon} aria-hidden="true" />
                <span>Menunggu lawan...</span>
              </div>
            )}
          </div>
        </div>

        {/* Daftar teman saling follow yang sedang ONLINE untuk diundang langsung */}
        {isHost && !lobbyData?.challenger && (
          <div className={styles.invitePanel}>
            <div className={styles.inviteHeader}>
              <FaUserPlus aria-hidden="true" />
              <h3>Undang Teman Online</h3>
            </div>
            {onlineMutualFriends.length === 0 ? (
              <p className={styles.inviteEmpty}>
                Belum ada teman saling follow yang sedang online. Bagikan kode room di atas!
              </p>
            ) : (
              <div className={styles.inviteList}>
                {onlineMutualFriends.map((friend) => {
                  const inv = inviteStatusByUid[friend.uid];
                  return (
                    <div key={friend.uid} className={styles.inviteRow}>
                      <div className={styles.inviteAvatar}>
                        {friend.photoURL ? (
                          <img src={friend.photoURL} alt={friend.username || friend.name} />
                        ) : (
                          <FaCircleUser aria-hidden="true" />
                        )}
                        <span className={styles.onlineDot} aria-hidden="true" />
                      </div>
                      <div className={styles.inviteMeta}>
                        <strong>{friend.username || friend.name || 'Teman'}</strong>
                        {inv?.status === 'declined' ? (
                          <span className={styles.declinedReason}>Ditolak: {inv.reason}</span>
                        ) : inv?.status === 'sent' ? (
                          <span className={styles.sentLabel}>Undangan terkirim</span>
                        ) : (
                          <span className={styles.onlineLabel}>Online</span>
                        )}
                      </div>
                      <button
                        type="button"
                        className={styles.inviteBtn}
                        onClick={() => handleInviteFriend(friend)}
                      >
                        {inv?.status === 'sent' ? 'Kirim Ulang' : 'Undang'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className={styles.lobbyBottomAction}>
          {isHost ? (
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={!lobbyData?.challenger || startingMatch}
              onClick={handleStartMatch}
            >
              <FaGamepad aria-hidden="true" />
              <span>{startingMatch ? 'Menyiapkan Soal...' : 'Mulai Duel'}</span>
            </button>
          ) : (
            <div className={styles.waitingStrip}>
              <FaHourglassHalf className={styles.spinIcon} aria-hidden="true" />
              <span>Menunggu Host memulai duel...</span>
            </div>
          )}
        </div>

        <ConfirmExitModal
          open={showExitModal}
          title="Keluar dari Lobby?"
          message={
            isHost
              ? 'Room akan dihapus jika Host keluar dari lobby.'
              : 'Apakah kamu yakin ingin meninggalkan lobby duel?'
          }
          confirmLabel="Ya, Keluar"
          cancelLabel="Batal"
          onConfirm={handleConfirmExit}
          onCancel={() => setShowExitModal(false)}
        />
      </div>
    );
  }

  // ==================== 4. MENU UTAMA DUEL 1V1 (CREATE & JOIN SAJA) ====================
  return (
    <div className={styles.page}>
      <div className={styles.headerRow}>
        <button
          type="button"
          className={styles.backIconBtn}
          onClick={() => navigate('/dashboard')}
          aria-label="Kembali ke beranda"
        >
          <FaArrowLeft aria-hidden="true" />
        </button>
        <div>
          <h1 className={styles.pageTitle}>Duel 1v1</h1>
          <p className={styles.pageSubtitle}>Buat pertandingan baru atau gabung dengan kode</p>
        </div>
      </div>

      {/* Switcher ringkas: hanya Create Match & Join Match */}
      <div className={styles.menuTabs} role="tablist" aria-label="Pilih aksi duel">
        <button
          type="button"
          role="tab"
          aria-selected={menuTab === 'create'}
          className={`${styles.menuTabBtn} ${menuTab === 'create' ? styles.menuTabActive : ''}`}
          onClick={() => setMenuTab('create')}
        >
          Create Match
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={menuTab === 'join'}
          className={`${styles.menuTabBtn} ${menuTab === 'join' ? styles.menuTabActive : ''}`}
          onClick={() => setMenuTab('join')}
        >
          Join Match
        </button>
      </div>

      {menuTab === 'create' ? (
        <div className={styles.panelCard}>
          <div className={styles.formField}>
            <label htmlFor="duel-level" className={styles.fieldLabel}>
              Kategori Jalur Belajar
            </label>
            <select
              id="duel-level"
              className={styles.selectInput}
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value)}
            >
              {ADMIN_LEVEL_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.formField}>
            <label htmlFor="duel-subject" className={styles.fieldLabel}>
              Mata Pelajaran
            </label>
            <select
              id="duel-subject"
              className={styles.selectInput}
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
            >
              {subjectsList.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.id} — {sub.name}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.formField}>
            <span className={styles.fieldLabel}>Jumlah Soal (5 – 10)</span>
            <div className={styles.stepperRow}>
              <button
                type="button"
                className={styles.stepperBtn}
                disabled={questionCount <= QUESTION_COUNT_MIN}
                onClick={() => setQuestionCount((c) => Math.max(QUESTION_COUNT_MIN, c - 1))}
                aria-label="Kurangi jumlah soal"
              >
                <FaMinus aria-hidden="true" />
              </button>
              <strong className={styles.stepperValue}>{questionCount} Soal</strong>
              <button
                type="button"
                className={styles.stepperBtn}
                disabled={questionCount >= QUESTION_COUNT_MAX}
                onClick={() => setQuestionCount((c) => Math.min(QUESTION_COUNT_MAX, c + 1))}
                aria-label="Tambah jumlah soal"
              >
                <FaPlus aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className={styles.formField}>
            <span className={styles.fieldLabel}>Sistem Permainan</span>
            <div className={styles.modeGrid}>
              <button
                type="button"
                className={`${styles.modeCard} ${selectedMode === 'rebutan' ? styles.modeCardActive : ''}`}
                onClick={() => setSelectedMode('rebutan')}
              >
                <strong>Rebutan Soal</strong>
                <span>Siapa cepat klik tombol, langsung jawab (+10 / -5)</span>
              </button>
              <button
                type="button"
                className={`${styles.modeCard} ${selectedMode === 'cepat' ? styles.modeCardActive : ''}`}
                onClick={() => setSelectedMode('cepat')}
              >
                <strong>Cepat-Cepatan</strong>
                <span>Jawab barengan, poin tertinggi menang (+10 / -5)</span>
              </button>
            </div>
          </div>

          <button type="button" className={styles.primaryBtn} onClick={handleCreateRoom}>
            <FaGamepad aria-hidden="true" />
            <span>Buat Match</span>
          </button>
        </div>
      ) : (
        <div className={styles.panelCard}>
          <div className={styles.formField}>
            <label htmlFor="duel-join-code" className={styles.fieldLabel}>
              Kode Room (6 Karakter)
            </label>
            <input
              id="duel-join-code"
              type="text"
              className={styles.codeInput}
              placeholder="ABC123"
              maxLength={6}
              value={inputRoomCode}
              onChange={(e) => setInputRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            />
          </div>
          <button
            type="button"
            className={styles.primaryBtn}
            disabled={inputRoomCode.trim().length < 4}
            onClick={handleJoinRoom}
          >
            <FaBolt aria-hidden="true" />
            <span>Gabung Match</span>
          </button>
        </div>
      )}
    </div>
  );
};

export default QuizLobby;
