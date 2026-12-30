// client/src/pages/QuizLobby.jsx
// Menu, Lobby, dan Arena Duel 1v1 real-time (Create Match / Join Match)
// Arsitektur ganda:
// - Firestore (`duelRooms/{roomId}`) + localStorage menyimpan room & otomatis dihapus saat selesai/keluar tiba-tiba.
// - Socket.IO berjalan sebagai pemantau ultra-cepat (status aktif/AFK/lag, undangan instan, & penentu siapa tercepat klik REBUT SOAL).
// - Fallback otomatis ke Socket.IO penuh bila aturan Firestore `duelRooms` belum di-deploy.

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
  FaLink,
  FaLayerGroup,
  FaCompass,
  FaSeedling,
  FaCrown,
  FaCalculator,
  FaFlask,
  FaGlobe,
  FaLanguage,
  FaBookOpen,
  FaRightToBracket,
  FaSpinner,
  FaPaste,
  FaShieldHalved,
  FaMagnifyingGlass,
} from 'react-icons/fa6';
import { db } from '../config/firebaseConfig';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { LEARNING_LEVELS } from '../constants/learningLevel';
import {
  fetchAvailableDuelSubjects,
  fetchDuelQuestionsForMatch,
  normalizeDuelAnswer,
  shuffleDuelQuestions,
} from '../services/duelQuestionService';
import {
  DUEL_BUZZ_ANSWER_MS,
  DUEL_POINTS_CORRECT,
  DUEL_POINTS_WRONG,
  DUEL_RACE_ROUND_MS,
  DUEL_REVEAL_DELAY_MS,
  advanceDuelRoundInFirestore,
  buzzDuelInFirestore,
  clearActiveDuelSession,
  createDuelRoomInFirestore,
  deleteDuelRoomInFirestore,
  finishDuelForfeitInFirestore,
  joinDuelRoomInFirestore,
  leaveDuelRoomInFirestore,
  sendDuelInviteInFirestore,
  setDuelPauseInFirestore,
  startDuelMatchInFirestore,
  submitDuelAnswerInFirestore,
  subscribeDuelRoom,
  timeoutDuelRoundInFirestore,
} from '../services/duelRoomService';
import RichMathContent from '../components/ui/RichMathContent';
import CustomAnswerInput from '../components/ui/CustomAnswerInput';
import ConfirmExitModal from '../components/ui/ConfirmExitModal';
import styles from './QuizLobby.module.css';

const QUESTION_COUNT_OPTIONS = [5, 6, 7, 8, 9, 10];

const DUEL_LEVEL_OPTIONS = [
  {
    id: 'semua',
    label: 'Semua Jalur',
    desc: 'Campuran semua tingkat',
    icon: FaLayerGroup,
  },
  ...LEARNING_LEVELS.map((lvl) => ({
    id: lvl.id,
    label: lvl.label,
    desc: lvl.desc,
    icon:
      lvl.id === 'fondasi'
        ? FaSeedling
        : lvl.id === 'masteri'
          ? FaCrown
          : FaCompass,
  })),
];

const getSubjectIcon = (subjectId) => {
  const id = String(subjectId || '').toUpperCase();
  if (id.includes('MTK') || id.includes('MAT')) return FaCalculator;
  if (id.includes('IPA') || id.includes('FIS') || id.includes('KIM') || id.includes('BIO')) return FaFlask;
  if (id.includes('IPS') || id.includes('GEO') || id.includes('SEJ') || id.includes('EKO')) return FaGlobe;
  if (id === 'EN' || id.includes('ING') || id.includes('ENG')) return FaLanguage;
  return FaBookOpen;
};

const getCleanLevelLabel = (levelId) => {
  const clean = String(levelId || '').trim().toLowerCase();
  const found = DUEL_LEVEL_OPTIONS.find((item) => item.id === clean);
  return found ? found.label : 'Semua Jalur';
};

const MATCH_OPPONENT_NAMES = [
  'Raka Pratama',
  'Nadia Putri',
  'Dimas Saputra',
  'Alya Rahma',
  'Fajar Nugroho',
  'Intan Permata',
  'Bayu Wijaya',
  'Siti Aisyah',
  'Rizky Ramadhan',
  'Daffa Mahendra',
  'Tari Kusuma',
  'Bagas Aditya',
  'Nisa Amalia',
  'Reza Kurniawan',
  'Kiki Handayani',
  'Gilang Mahesa',
  'Citra Lestari',
  'Yoga Santoso',
];

const getTimestampMs = (val) => {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val.toMillis === 'function') return val.toMillis();
  if (val instanceof Date) return val.getTime();
  if (typeof val.seconds === 'number') return val.seconds * 1000;
  const parsed = Date.parse(val);
  return Number.isNaN(parsed) ? 0 : parsed;
};

const randomBetween = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

const OPPONENT_SKILL_PROFILES = [
  {
    id: 'mudah',
    weight: 25,
    accuracyMin: 0.35,
    accuracyMax: 0.5,
    buzzRange: [5200, 11800],
    thinkRange: [4200, 9200],
    raceRange: [7500, 17500],
  },
  {
    id: 'sedang',
    weight: 35,
    accuracyMin: 0.55,
    accuracyMax: 0.7,
    buzzRange: [3400, 8400],
    thinkRange: [2800, 6800],
    raceRange: [5000, 13500],
  },
  {
    id: 'pintar',
    weight: 25,
    accuracyMin: 0.75,
    accuracyMax: 0.85,
    buzzRange: [2100, 5600],
    thinkRange: [2000, 5000],
    raceRange: [3200, 9000],
  },
  {
    id: 'kilat',
    weight: 15,
    accuracyMin: 0.84,
    accuracyMax: 0.92,
    buzzRange: [1100, 3200],
    thinkRange: [1200, 3200],
    raceRange: [2000, 5600],
  },
];

const pickRandomOpponentProfile = () => {
  const totalWeight = OPPONENT_SKILL_PROFILES.reduce((sum, p) => sum + p.weight, 0);
  let roll = Math.random() * totalWeight;
  for (const profile of OPPONENT_SKILL_PROFILES) {
    roll -= profile.weight;
    if (roll <= 0) {
      const accuracy =
        profile.accuracyMin + Math.random() * (profile.accuracyMax - profile.accuracyMin);
      return { ...profile, accuracy };
    }
  }
  const fallback = OPPONENT_SKILL_PROFILES[1];
  return { ...fallback, accuracy: 0.62 };
};

const makeWrongNumericAnswer = (correctRaw) => {
  const numeric = Number(String(correctRaw).replace(',', '.'));
  if (Number.isFinite(numeric)) {
    const absVal = Math.abs(numeric);
    const stepChoices =
      absVal >= 50
        ? [2, 3, 5, 10, 12]
        : absVal >= 15
          ? [1, 2, 3, 4, 5]
          : [1, 2, 3];
    const mag = stepChoices[Math.floor(Math.random() * stepChoices.length)];
    const sign = Math.random() < 0.5 ? -1 : 1;
    const candidate = Number.isInteger(numeric)
      ? String(numeric + sign * mag)
      : String(Math.round((numeric + sign * mag * 0.5) * 10) / 10);
    if (normalizeDuelAnswer(candidate) !== normalizeDuelAnswer(correctRaw)) {
      return candidate;
    }
    return String(numeric + 1);
  }
  return String(randomBetween(1, 9));
};

const makeWrongTextAnswer = (correctRaw) => {
  const clean = String(correctRaw || '').trim();
  const fallbacks = ['kurang tahu', 'bukan', 'salah', 'lainnya', 'tidak ada'];
  if (clean.length >= 3) {
    const chars = clean.split('');
    const pos = Math.min(chars.length - 1, randomBetween(1, chars.length - 1));
    const swaps = { a: 'e', e: 'a', i: 'e', o: 'u', u: 'o', s: 'z', k: 'g', t: 'd', n: 'm' };
    const lower = chars[pos].toLowerCase();
    chars[pos] = swaps[lower] || (lower === 'x' ? 'a' : 'x');
    const mutated = chars.join('');
    if (normalizeDuelAnswer(mutated) !== normalizeDuelAnswer(clean)) {
      return mutated;
    }
  }
  return fallbacks.find((w) => normalizeDuelAnswer(w) !== normalizeDuelAnswer(clean)) || 'salah';
};

const buildOpponentAnswer = (question, level = 'semua', profile = null) => {
  const defaultAccuracyMap = {
    fondasi: 0.56,
    eksplorasi: 0.64,
    masteri: 0.72,
    semua: 0.62,
  };
  const baseAccuracy =
    typeof profile?.accuracy === 'number'
      ? profile.accuracy
      : (defaultAccuracyMap[String(level || 'semua').toLowerCase()] ?? 0.62);
  // Beri sedikit variasi alami per soal agar tidak monoton
  const effectiveAccuracy = Math.max(0.2, Math.min(0.92, baseAccuracy + (Math.random() - 0.5) * 0.14));
  const willBeCorrect = Math.random() < effectiveAccuracy;
  const correctRaw = String(question?.correctAnswer ?? '').trim();

  if (question?.inputType === 'choice' && Array.isArray(question.options) && question.options.length > 1) {
    const correctIdx = Number(correctRaw);
    let chosenIdx = Number.isInteger(correctIdx) ? correctIdx : 0;
    if (!willBeCorrect) {
      const wrongIndices = question.options
        .map((_, idx) => idx)
        .filter((idx) => idx !== chosenIdx);
      chosenIdx = wrongIndices[Math.floor(Math.random() * wrongIndices.length)] ?? chosenIdx;
    }
    const isCorrect = String(chosenIdx) === correctRaw;
    return {
      rawAnswer: String(chosenIdx),
      displayAnswer: question.options[chosenIdx] || String(chosenIdx),
      isCorrect,
    };
  }

  if (willBeCorrect) {
    return {
      rawAnswer: correctRaw,
      displayAnswer: correctRaw,
      isCorrect: true,
    };
  }

  if (question?.inputType === 'numpad') {
    const wrongNum = makeWrongNumericAnswer(correctRaw);
    return {
      rawAnswer: wrongNum,
      displayAnswer: wrongNum,
      isCorrect: normalizeDuelAnswer(wrongNum) === normalizeDuelAnswer(correctRaw),
    };
  }

  const wrongText = makeWrongTextAnswer(correctRaw);
  return {
    rawAnswer: wrongText,
    displayAnswer: wrongText,
    isCorrect: normalizeDuelAnswer(wrongText) === normalizeDuelAnswer(correctRaw),
  };
};

const computeLocalReveal = (currentQ, answers, reasonText) => {
  const displayCorrect =
    currentQ?.inputType === 'choice'
      ? currentQ.options?.[Number(currentQ.correctAnswer)] || currentQ.correctAnswer
      : currentQ?.correctAnswer || '';
  return {
    correctAnswer: displayCorrect,
    explanation: currentQ?.explanation || '',
    answers: { ...(answers || {}) },
    reason: reasonText,
  };
};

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

  const [creatingRoom, setCreatingRoom] = useState(false);
  const [joiningRoom, setJoiningRoom] = useState(false);
  const [copiedType, setCopiedType] = useState(''); // 'code' | 'link' | ''

  const [roomEngine, setRoomEngine] = useState('firestore'); // 'firestore' | 'socket' | 'local'
  const [lobbyData, setLobbyData] = useState(null);
  const [startingMatch, setStartingMatch] = useState(false);
  const [searchingOpponent, setSearchingOpponent] = useState(false);
  const [searchElapsedSec, setSearchElapsedSec] = useState(0);
  const [showExitModal, setShowExitModal] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [fastBuzzWinner, setFastBuzzWinner] = useState(null); // { questionIndex, winnerUid, winnerName }

  // State undangan teman mutual online & auto-refresh
  const [allUsers, setAllUsers] = useState([]);
  const [followersList, setFollowersList] = useState([]);
  const [followingList, setFollowingList] = useState([]);
  const [inviteStatusByUid, setInviteStatusByUid] = useState({}); // { [uid]: { status, reason } }
  const [onlineRefreshTick, setOnlineRefreshTick] = useState(0);

  const hasRequestedStatus = useRef(false);
  const lastHandledCreatedRoomRef = useRef('');
  const createTimeoutRef = useRef(null);
  const joinTimeoutRef = useRef(null);
  const copiedTimerRef = useRef(null);
  const advanceTimerRef = useRef(null);
  const finishDeleteTimerRef = useRef(null);
  const searchFallbackTimerRef = useRef(null);
  const searchTickTimerRef = useRef(null);
  const oppActionTimerRef = useRef(null);
  const lobbyDataRef = useRef(null);
  const roomEngineRef = useRef('firestore');
  const seenDeclineTsRef = useRef({});
  const buzzInFlightRef = useRef(false);
  const lastChallengerUidRef = useRef(null);
  const searchingActiveRef = useRef(false);
  const pendingSearchQuestionsRef = useRef([]);
  const oppProfileRef = useRef(null);

  useEffect(() => {
    lobbyDataRef.current = lobbyData;
  }, [lobbyData]);

  useEffect(() => {
    roomEngineRef.current = roomEngine;
  }, [roomEngine]);

  const roomCodeUpper = lobbyId ? lobbyId.trim().toUpperCase() : '';
  const isLocalMatch = roomEngine === 'local' && Boolean(lobbyData?.match);
  const isInsideLobby = Boolean(roomCodeUpper) || isLocalMatch;
  const activeRoomDisplay = roomCodeUpper || lobbyData?.roomId || '';
  const match = lobbyData?.match || null;
  const isMatchActive = match && (match.status === 'playing' || match.status === 'paused');
  const isHostUser = Boolean(lobbyData?.host?.uid && lobbyData.host.uid === currentUser?.uid);

  const selectedSubjectMeta = useMemo(
    () => subjectsList.find((s) => s.id === selectedSubject) || subjectsList[0] || { id: 'MTK', name: 'Matematika' },
    [subjectsList, selectedSubject]
  );

  // Bersihkan timer lokal saat komponen dilepas
  const clearSearchTimers = useCallback(() => {
    searchingActiveRef.current = false;
    if (searchFallbackTimerRef.current) {
      window.clearTimeout(searchFallbackTimerRef.current);
      searchFallbackTimerRef.current = null;
    }
    if (searchTickTimerRef.current) {
      window.clearInterval(searchTickTimerRef.current);
      searchTickTimerRef.current = null;
    }
  }, []);

  const clearOppTimers = useCallback(() => {
    if (oppActionTimerRef.current) {
      window.clearTimeout(oppActionTimerRef.current);
      oppActionTimerRef.current = null;
    }
  }, []);

  useEffect(
    () => () => {
      if (createTimeoutRef.current) window.clearTimeout(createTimeoutRef.current);
      if (joinTimeoutRef.current) window.clearTimeout(joinTimeoutRef.current);
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
      if (finishDeleteTimerRef.current) window.clearTimeout(finishDeleteTimerRef.current);
      clearSearchTimers();
      clearOppTimers();
    },
    [clearSearchTimers, clearOppTimers]
  );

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
    if (!currentUser?.uid || !isInsideLobby || isLocalMatch) return undefined;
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
  }, [currentUser?.uid, isInsideLobby, isLocalMatch]);

  // Auto-refresh daftar teman online setiap 3 detik di lobby
  useEffect(() => {
    if (!isInsideLobby || isLocalMatch || isMatchActive) return undefined;
    const requestRefresh = () => {
      setOnlineRefreshTick((prev) => prev + 1);
      if (socket?.connected) {
        socket.emit('request_online_users');
      }
    };
    requestRefresh();
    const timer = window.setInterval(requestRefresh, 3000);
    return () => window.clearInterval(timer);
  }, [isInsideLobby, isLocalMatch, isMatchActive, socket]);

  const onlineMutualFriends = useMemo(() => {
    if (!currentUser?.uid) return [];
    const followerSet = new Set(followersList.map((f) => f.uid || f.id).filter(Boolean));
    const followingSet = new Set(followingList.map((f) => f.uid || f.id).filter(Boolean));
    const onlineSet = new Set(onlineUserIds);
    const checkNow = Date.now() + (onlineRefreshTick * 0);
    return allUsers.filter((u) => {
      if (!u.uid || u.uid === currentUser.uid) return false;
      if (!followerSet.has(u.uid) || !followingSet.has(u.uid)) return false;
      if (onlineSet.has(u.uid)) return true;
      const lastSeenMs = getTimestampMs(u.lastSeen || u.lastActiveAt || u.updatedAt);
      return Boolean(u.isOnline) && lastSeenMs > 0 && checkNow - lastSeenMs <= 90000;
    });
  }, [allUsers, followersList, followingList, onlineUserIds, currentUser?.uid, onlineRefreshTick]);

  // Sinkronisasi room real-time dari Firestore (`duelRooms/{roomId}`)
  useEffect(() => {
    if (!roomCodeUpper || !currentUser?.uid || roomEngine !== 'firestore') return undefined;

    let active = true;
    let joinedAttempted = false;

    const unsubscribe = subscribeDuelRoom(
      roomCodeUpper,
      (data) => {
        if (!active) return;

        // Bila user masuk lewat link/undangan dan belum menjadi challenger, otomatis isi slot
        if (
          !joinedAttempted &&
          data.host?.uid !== currentUser.uid &&
          (!data.challenger || data.challenger.uid === currentUser.uid)
        ) {
          joinedAttempted = true;
          joinDuelRoomInFirestore({
            roomId: roomCodeUpper,
            uid: currentUser.uid,
            name: currentUser.username || currentUser.name || 'Penantang',
            photoURL: currentUser.photoURL || '',
          }).catch(() => {});
        }

        // Notifikasi saat lawan baru masuk/keluar
        const nextChalUid = data.challenger?.uid || null;
        if (lastChallengerUidRef.current !== null && lastChallengerUidRef.current !== nextChalUid) {
          if (nextChalUid && data.host?.uid === currentUser.uid) {
            toast.success(`${data.challenger?.name || 'Lawan'} bergabung ke lobby!`);
          } else if (!nextChalUid && data.host?.uid === currentUser.uid && data.status === 'waiting') {
            toast.error('Lawan keluar dari lobby.');
          }
        }
        lastChallengerUidRef.current = nextChalUid;

        // Sinkronkan penolakan undangan dari Firestore (agar host tetap dapat alasan meski socket reconnect)
        if (data.inviteDeclines && data.host?.uid === currentUser.uid) {
          Object.entries(data.inviteDeclines).forEach(([declinerUid, info]) => {
            const ts = Number(info?.declinedAtMs || 0);
            if (ts > (seenDeclineTsRef.current[declinerUid] || 0)) {
              const isFirstLoad = Object.keys(seenDeclineTsRef.current).length === 0 && Date.now() - ts > 5000;
              seenDeclineTsRef.current[declinerUid] = ts;
              setInviteStatusByUid((prev) => ({
                ...prev,
                [declinerUid]: { status: 'declined', reason: info?.reason || 'Lain kali ya' },
              }));
              if (!isFirstLoad) {
                toast(`${info?.name || 'Teman'} menolak: ${info?.reason || 'Lain kali ya'}`, {
                  icon: '💬',
                  duration: 4200,
                });
              }
            }
          });
        }

        setLobbyData(data);
        setStartingMatch(false);
      },
      () => {
        if (!active) return;
        // Jika room dihapus di Firestore saat masih di lobby/belum selesai, cek apakah socket fallback masih ada
        const prevMatch = lobbyDataRef.current?.match;
        if (prevMatch?.status === 'finished') {
          clearActiveDuelSession(roomCodeUpper);
          return;
        }
        if (socket?.connected && !lobbyDataRef.current) {
          setRoomEngine('socket');
          socket.emit('get_room_status', {
            roomId: roomCodeUpper,
            uid: currentUser.uid,
            name: currentUser.username || currentUser.name || 'Pemain',
            photoURL: currentUser.photoURL || '',
          });
          return;
        }
        clearActiveDuelSession(roomCodeUpper);
        setLobbyData(null);
        toast.error('Room duel sudah ditutup atau berakhir.');
        navigate('/contest/1v1');
      },
      (err) => {
        if (!active) return;
        if (err?.code === 'permission-denied') {
          setRoomEngine('socket');
          if (socket) {
            socket.emit('get_room_status', {
              roomId: roomCodeUpper,
              uid: currentUser.uid,
              name: currentUser.username || currentUser.name || 'Pemain',
              photoURL: currentUser.photoURL || '',
            });
          }
        }
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [roomCodeUpper, currentUser?.uid, currentUser?.username, currentUser?.name, currentUser?.photoURL, roomEngine, socket, navigate]);

  // Reset fast buzz lock lokal ketika berganti soal
  const currentQuestionIdx = match?.currentIndex ?? -1;
  useEffect(() => {
    setFastBuzzWinner(null);
    buzzInFlightRef.current = false;
    if (socket?.connected && roomCodeUpper && match?.roundPhase === 'open') {
      socket.emit('duel_clear_buzz', { roomId: roomCodeUpper, questionIndex: currentQuestionIdx });
    }
  }, [currentQuestionIdx, match?.roundPhase, roomCodeUpper, socket]);

  // Auto-advance ronde setelah reveal (Firestore mode & local match mode)
  useEffect(() => {
    if (!match) return undefined;
    if (roomEngine === 'socket') return undefined;
    if (match.status !== 'playing' || match.roundPhase !== 'reveal') {
      if (advanceTimerRef.current) {
        window.clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = null;
      }
      return undefined;
    }

    if (roomEngine === 'local') {
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = window.setTimeout(() => {
        setLobbyData((prev) => {
          if (!prev?.match || prev.match.roundPhase !== 'reveal') return prev;
          const m = prev.match;
          const nextIdx = m.currentIndex + 1;
          if (nextIdx >= m.questions.length) {
            const hUid = prev.host.uid;
            const cUid = prev.challenger.uid;
            const hScore = Number(m.scores?.[hUid] || 0);
            const cScore = Number(m.scores?.[cUid] || 0);
            let winnerUid = null;
            let isDraw = false;
            if (hScore > cScore) winnerUid = hUid;
            else if (cScore > hScore) winnerUid = cUid;
            else isDraw = true;
            return {
              ...prev,
              status: 'finished',
              match: {
                ...m,
                status: 'finished',
                roundPhase: 'finished',
                winnerUid,
                isDraw,
                roundEndsAt: null,
              },
            };
          }
          return {
            ...prev,
            match: {
              ...m,
              currentIndex: nextIdx,
              currentQuestion: m.questions[nextIdx],
              roundPhase: 'open',
              buzzedByUid: null,
              buzzedByName: null,
              attemptedUids: [],
              answers: {},
              answeredUids: [],
              lastReveal: null,
              roundEndsAt: prev.mode === 'cepat' ? Date.now() + DUEL_RACE_ROUND_MS : null,
            },
          };
        });
      }, DUEL_REVEAL_DELAY_MS);
      return () => {
        if (advanceTimerRef.current) {
          window.clearTimeout(advanceTimerRef.current);
          advanceTimerRef.current = null;
        }
      };
    }

    if (!roomCodeUpper) return undefined;
    const expectedIdx = match.currentIndex;
    const delay = isHostUser ? DUEL_REVEAL_DELAY_MS : DUEL_REVEAL_DELAY_MS + 900;
    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = window.setTimeout(() => {
      advanceDuelRoundInFirestore({ roomId: roomCodeUpper, expectedIndex: expectedIdx }).catch(() => {});
    }, delay);

    return () => {
      if (advanceTimerRef.current) {
        window.clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = null;
      }
    };
  }, [roomEngine, roomCodeUpper, match, isHostUser]);

  // Hapus otomatis dokumen room Firestore setelah game selesai (tunggu 15 detik agar hasil terbaca kedua pemain)
  useEffect(() => {
    if (!roomCodeUpper || match?.status !== 'finished' || roomEngine === 'local') return undefined;
    clearActiveDuelSession(roomCodeUpper);

    if (roomEngine === 'firestore') {
      if (finishDeleteTimerRef.current) window.clearTimeout(finishDeleteTimerRef.current);
      finishDeleteTimerRef.current = window.setTimeout(() => {
        deleteDuelRoomInFirestore(roomCodeUpper);
      }, 15000);
    }

    if (socket?.connected) {
      socket.emit('duel_unwatch_room', { roomId: roomCodeUpper, uid: currentUser?.uid });
    }

    return () => {
      if (finishDeleteTimerRef.current) {
        window.clearTimeout(finishDeleteTimerRef.current);
        finishDeleteTimerRef.current = null;
      }
    };
  }, [roomCodeUpper, match?.status, roomEngine, socket, currentUser?.uid]);

  // Cek timer lokal + auto-timeout ronde & forfeit pause pada mode Firestore / Local
  useEffect(() => {
    if (!isMatchActive) return undefined;
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);

      const curLobby = lobbyDataRef.current;
      const curMatch = curLobby?.match;
      if (!curMatch) return;

      if (roomEngineRef.current === 'local') {
        if (curMatch.status === 'playing' && curMatch.roundEndsAt && now >= curMatch.roundEndsAt) {
          clearOppTimers();
          setLobbyData((prev) => {
            if (!prev?.match || prev.match.status !== 'playing' || !prev.match.roundEndsAt) return prev;
            if (Date.now() < prev.match.roundEndsAt) return prev;
            const m = prev.match;
            const currentQ = m.questions[m.currentIndex];
            if (prev.mode === 'cepat' && m.roundPhase === 'open') {
              return {
                ...prev,
                match: {
                  ...m,
                  roundPhase: 'reveal',
                  roundEndsAt: null,
                  lastReveal: computeLocalReveal(currentQ, m.answers, 'Waktu habis!'),
                },
              };
            }
            if (prev.mode === 'rebutan' && m.roundPhase === 'buzzed') {
              const timedOutUid = m.buzzedByUid;
              const players = [prev.host, prev.challenger].filter(Boolean);
              const other = players.find((p) => p.uid !== timedOutUid);
              const scores = { ...(m.scores || {}) };
              const wrongCounts = { ...(m.wrongCounts || {}) };
              const answers = { ...(m.answers || {}) };
              const attemptedUids = [...(m.attemptedUids || [])];
              if (timedOutUid) {
                scores[timedOutUid] = Number(scores[timedOutUid] || 0) - DUEL_POINTS_WRONG;
                wrongCounts[timedOutUid] = Number(wrongCounts[timedOutUid] || 0) + 1;
                answers[timedOutUid] = {
                  answer: '(Waktu habis)',
                  isCorrect: false,
                  delta: -DUEL_POINTS_WRONG,
                };
                if (!attemptedUids.includes(timedOutUid)) attemptedUids.push(timedOutUid);
              }
              if (other && !attemptedUids.includes(other.uid)) {
                return {
                  ...prev,
                  match: {
                    ...m,
                    scores,
                    wrongCounts,
                    answers,
                    answeredUids: Object.keys(answers),
                    attemptedUids,
                    buzzedByUid: other.uid,
                    buzzedByName: other.name || 'Lawan',
                    roundEndsAt: Date.now() + DUEL_BUZZ_ANSWER_MS,
                  },
                };
              }
              return {
                ...prev,
                match: {
                  ...m,
                  scores,
                  wrongCounts,
                  answers,
                  answeredUids: Object.keys(answers),
                  attemptedUids,
                  roundPhase: 'reveal',
                  roundEndsAt: null,
                  lastReveal: computeLocalReveal(currentQ, answers, 'Waktu menjawab habis!'),
                },
              };
            }
            return prev;
          });
        }
        return;
      }

      if (roomEngineRef.current !== 'firestore' || !roomCodeUpper) return;

      if (curMatch.status === 'playing' && curMatch.roundEndsAt && now >= curMatch.roundEndsAt + 1200) {
        timeoutDuelRoundInFirestore({
          roomId: roomCodeUpper,
          expectedIndex: curMatch.currentIndex,
        }).catch(() => {});
      } else if (
        curMatch.status === 'paused' &&
        curMatch.pauseDeadlineAt &&
        now >= curMatch.pauseDeadlineAt &&
        curMatch.pausedByUid
      ) {
        finishDuelForfeitInFirestore({
          roomId: roomCodeUpper,
          forfeitByUid: curMatch.pausedByUid,
        }).catch(() => {});
      }
    }, 350);
    return () => window.clearInterval(id);
  }, [isMatchActive, roomCodeUpper, clearOppTimers]);

  // Helper lokal: catat jawaban lawan pada match random tanpa lawan manusia
  const commitLocalOpponentAnswer = useCallback((oppUid, expectedIdx) => {
    setLobbyData((prev) => {
      if (!prev?.match || prev.match.status !== 'playing') return prev;
      const m = prev.match;
      if (m.currentIndex !== expectedIdx) return prev;
      const currentQ = m.questions[m.currentIndex];
      const oppPlayer = prev.challenger;
      const myPlayer = prev.host;
      if (!currentQ || !oppPlayer || !myPlayer) return prev;

      const pick = buildOpponentAnswer(currentQ, prev.level, oppProfileRef.current);
      const scores = { ...(m.scores || {}) };
      const correctCounts = { ...(m.correctCounts || {}) };
      const wrongCounts = { ...(m.wrongCounts || {}) };
      const answers = { ...(m.answers || {}) };
      const attemptedUids = [...(m.attemptedUids || [])];

      if (prev.mode === 'rebutan') {
        if (m.roundPhase !== 'buzzed' || m.buzzedByUid !== oppUid) return prev;
        if (pick.isCorrect) {
          scores[oppUid] = Number(scores[oppUid] || 0) + DUEL_POINTS_CORRECT;
          correctCounts[oppUid] = Number(correctCounts[oppUid] || 0) + 1;
          answers[oppUid] = { answer: pick.displayAnswer, isCorrect: true, delta: DUEL_POINTS_CORRECT };
          return {
            ...prev,
            match: {
              ...m,
              scores,
              correctCounts,
              answers,
              answeredUids: Object.keys(answers),
              roundPhase: 'reveal',
              roundEndsAt: null,
              lastReveal: computeLocalReveal(
                currentQ,
                answers,
                `${oppPlayer.name} menjawab benar! (+${DUEL_POINTS_CORRECT})`
              ),
            },
          };
        }
        scores[oppUid] = Number(scores[oppUid] || 0) - DUEL_POINTS_WRONG;
        wrongCounts[oppUid] = Number(wrongCounts[oppUid] || 0) + 1;
        answers[oppUid] = { answer: pick.displayAnswer, isCorrect: false, delta: -DUEL_POINTS_WRONG };
        if (!attemptedUids.includes(oppUid)) attemptedUids.push(oppUid);

        if (!attemptedUids.includes(myPlayer.uid)) {
          return {
            ...prev,
            match: {
              ...m,
              scores,
              wrongCounts,
              answers,
              answeredUids: Object.keys(answers),
              attemptedUids,
              buzzedByUid: myPlayer.uid,
              buzzedByName: myPlayer.name || 'Kamu',
              roundEndsAt: Date.now() + DUEL_BUZZ_ANSWER_MS,
            },
          };
        }
        return {
          ...prev,
          match: {
            ...m,
            scores,
            wrongCounts,
            answers,
            answeredUids: Object.keys(answers),
            attemptedUids,
            roundPhase: 'reveal',
            roundEndsAt: null,
            lastReveal: computeLocalReveal(currentQ, answers, 'Kedua pemain belum tepat.'),
          },
        };
      }

      // Mode Cepat-Cepatan
      if (m.roundPhase !== 'open' || answers[oppUid]) return prev;
      const delta = pick.isCorrect ? DUEL_POINTS_CORRECT : -DUEL_POINTS_WRONG;
      scores[oppUid] = Number(scores[oppUid] || 0) + delta;
      if (pick.isCorrect) correctCounts[oppUid] = Number(correctCounts[oppUid] || 0) + 1;
      else wrongCounts[oppUid] = Number(wrongCounts[oppUid] || 0) + 1;
      answers[oppUid] = { answer: pick.displayAnswer, isCorrect: pick.isCorrect, delta };

      const answeredUids = Object.keys(answers);
      const allAnswered = answeredUids.length >= 2;
      return {
        ...prev,
        match: {
          ...m,
          scores,
          correctCounts,
          wrongCounts,
          answers,
          answeredUids,
          ...(allAnswered
            ? {
                roundPhase: 'reveal',
                roundEndsAt: null,
                lastReveal: computeLocalReveal(currentQ, answers, 'Kedua pemain sudah menjawab!'),
              }
            : {}),
        },
      };
    });
  }, []);

  // Penjadwal aksi lawan natural untuk random match tanpa lawan manusia
  const localRoundKey = isLocalMatch
    ? `${match?.currentIndex}-${match?.roundPhase}-${match?.buzzedByUid || 'none'}-${match?.answeredUids?.join(',') || ''}`
    : '';

  useEffect(() => {
    clearOppTimers();
    if (!isLocalMatch || !match || match.status !== 'playing') return undefined;
    const opp = lobbyData?.challenger;
    if (!opp?.uid) return undefined;
    const expectedIdx = match.currentIndex;

    const profile = oppProfileRef.current || OPPONENT_SKILL_PROFILES[1];
    const [buzzMin, buzzMax] = profile.buzzRange;
    const [thinkMin, thinkMax] = profile.thinkRange;
    const [raceMin, raceMax] = profile.raceRange;

    if (lobbyData.mode === 'rebutan') {
      if (match.roundPhase === 'open' && !(match.attemptedUids || []).includes(opp.uid)) {
        const buzzDelay = randomBetween(buzzMin, buzzMax);
        oppActionTimerRef.current = window.setTimeout(() => {
          setLobbyData((prev) => {
            if (!prev?.match || prev.match.status !== 'playing') return prev;
            if (prev.match.currentIndex !== expectedIdx || prev.match.roundPhase !== 'open') return prev;
            return {
              ...prev,
              match: {
                ...prev.match,
                roundPhase: 'buzzed',
                buzzedByUid: opp.uid,
                buzzedByName: opp.name,
                roundEndsAt: Date.now() + DUEL_BUZZ_ANSWER_MS,
              },
            };
          });
        }, buzzDelay);
      } else if (match.roundPhase === 'buzzed' && match.buzzedByUid === opp.uid) {
        const thinkDelay = randomBetween(thinkMin, thinkMax);
        oppActionTimerRef.current = window.setTimeout(() => {
          commitLocalOpponentAnswer(opp.uid, expectedIdx);
        }, thinkDelay);
      }
    } else if (
      lobbyData.mode === 'cepat' &&
      match.roundPhase === 'open' &&
      !(match.answeredUids || []).includes(opp.uid)
    ) {
      const raceDelay = randomBetween(raceMin, raceMax);
      oppActionTimerRef.current = window.setTimeout(() => {
        commitLocalOpponentAnswer(opp.uid, expectedIdx);
      }, raceDelay);
    }

    return () => clearOppTimers();
  }, [isLocalMatch, localRoundKey, lobbyData?.mode, lobbyData?.challenger, match, commitLocalOpponentAnswer, clearOppTimers]);

  // Pemantau presence ultra-cepat via Socket.IO (untuk room Firestore) + heartbeat mode socket
  useEffect(() => {
    if (!socket || !currentUser?.uid || !roomCodeUpper) return undefined;

    const myName = currentUser.username || currentUser.name || 'Pemain';
    const role = isHostUser ? 'host' : 'challenger';

    const sendPing = () => {
      if (!socket.connected) return;
      if (roomEngine === 'firestore') {
        socket.emit('duel_presence_ping', {
          roomId: roomCodeUpper,
          uid: currentUser.uid,
          name: myName,
          visible: document.visibilityState === 'visible',
          playing: Boolean(isMatchActive),
        });
      } else if (isMatchActive) {
        socket.emit('duel_heartbeat', {
          roomId: roomCodeUpper,
          uid: currentUser.uid,
          visible: document.visibilityState === 'visible',
        });
      }
    };

    if (roomEngine === 'firestore') {
      socket.emit('duel_watch_room', {
        roomId: roomCodeUpper,
        uid: currentUser.uid,
        name: myName,
        role,
        playing: Boolean(isMatchActive),
      });
    }

    sendPing();
    const hbInterval = window.setInterval(sendPing, isMatchActive ? 1500 : 4000);
    const handleVis = () => {
      sendPing();
      // Bila tab tersembunyi saat duel aktif (Firestore mode), pause langsung meski tanpa socket
      if (roomEngine === 'firestore' && isMatchActive && document.visibilityState === 'hidden') {
        setDuelPauseInFirestore({
          roomId: roomCodeUpper,
          paused: true,
          pausedByUid: currentUser.uid,
          pausedByName: myName,
          pauseReason: 'afk',
        }).catch(() => {});
      } else if (
        roomEngine === 'firestore' &&
        match?.status === 'paused' &&
        match?.pausedByUid === currentUser.uid &&
        document.visibilityState === 'visible'
      ) {
        setDuelPauseInFirestore({ roomId: roomCodeUpper, paused: false }).catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', handleVis);
    return () => {
      window.clearInterval(hbInterval);
      document.removeEventListener('visibilitychange', handleVis);
      if (roomEngine === 'firestore' && socket.connected) {
        socket.emit('duel_unwatch_room', { roomId: roomCodeUpper, uid: currentUser.uid });
      }
    };
  }, [socket, currentUser?.uid, currentUser?.username, currentUser?.name, roomCodeUpper, roomEngine, isHostUser, isMatchActive, match?.status, match?.pausedByUid]);

  // Saat menutup tab / reload keluar tiba-tiba, beri tahu socket segera
  useEffect(() => {
    if (!roomCodeUpper || !currentUser?.uid) return undefined;
    const handlePageHide = () => {
      if (socket?.connected) {
        socket.emit('duel_unwatch_room', { roomId: roomCodeUpper, uid: currentUser.uid });
      }
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => window.removeEventListener('pagehide', handlePageHide);
  }, [roomCodeUpper, currentUser?.uid, socket]);

  // Helper transisi masuk room baru tanpa duplikasi toast/emit
  const enterCreatedRoom = useCallback(
    (roomId, lobby, engine = 'firestore') => {
      if (!roomId) return;
      const upper = String(roomId).trim().toUpperCase();
      if (lastHandledCreatedRoomRef.current === upper) return;
      lastHandledCreatedRoomRef.current = upper;
      if (createTimeoutRef.current) {
        window.clearTimeout(createTimeoutRef.current);
        createTimeoutRef.current = null;
      }
      setRoomEngine(engine);
      setCreatingRoom(false);
      hasRequestedStatus.current = true;
      lastChallengerUidRef.current = null;
      seenDeclineTsRef.current = {};
      if (lobby) setLobbyData(lobby);
      toast.success('Room duel siap!', { id: 'duel-room-created' });
      navigate(`/contest/1v1/lobby/${upper}`);
    },
    [navigate]
  );

  // Listener Socket.IO real-time (buzzer kilat, pause/resume, undangan, & fallback mode socket)
  useEffect(() => {
    if (!socket) return undefined;

    const handleRoomCreated = ({ roomId, lobby }) => {
      if (roomEngineRef.current !== 'socket') return;
      enterCreatedRoom(roomId, lobby, 'socket');
    };

    const handleRoomUpdated = (data) => {
      if (joinTimeoutRef.current) {
        window.clearTimeout(joinTimeoutRef.current);
        joinTimeoutRef.current = null;
      }
      setJoiningRoom(false);
      if (roomEngineRef.current === 'socket') {
        setLobbyData(data);
      }
    };

    const handleDuelState = (data) => {
      if (roomEngineRef.current === 'socket') {
        setLobbyData(data);
      }
    };

    const handleGameStarted = (data) => {
      if (roomEngineRef.current === 'socket') {
        setStartingMatch(false);
        setLobbyData(data);
        toast.success('Duel dimulai!');
      }
    };

    const handleJoinError = ({ message }) => {
      if (roomEngineRef.current !== 'socket') return;
      if (joinTimeoutRef.current) {
        window.clearTimeout(joinTimeoutRef.current);
        joinTimeoutRef.current = null;
      }
      setJoiningRoom(false);
      toast.error(message || 'Gagal bergabung ke room.');
      setLobbyData(null);
      navigate('/contest/1v1');
    };

    const handleDuelError = ({ message }) => {
      if (roomEngineRef.current !== 'socket') return;
      setStartingMatch(false);
      toast.error(message || 'Gagal memulai duel.');
    };

    const handleChallengerJoined = ({ message }) => {
      if (roomEngineRef.current === 'socket') {
        toast.success(message || 'Lawan bergabung!');
      }
    };

    const handleChallengerLeft = ({ message }) => {
      if (roomEngineRef.current === 'socket') {
        toast.error(message || 'Lawan keluar dari lobby.');
      }
    };

    const handlePlayerLeft = ({ message }) => {
      if (roomEngineRef.current === 'socket') {
        toast.error(message || 'Host membubarkan room.');
        setLobbyData(null);
        navigate('/contest/1v1');
      }
    };

    const handleInviteFeedback = ({ recipientUid, status, message }) => {
      if (status === 'sent') {
        setInviteStatusByUid((prev) => ({
          ...prev,
          [recipientUid]: { status: 'sent', reason: '' },
        }));
        toast.success(message || 'Undangan terkirim.');
      } else if (roomEngineRef.current === 'socket') {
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

    // Event kilat dari Socket.IO watcher untuk room Firestore
    const handleFastBuzzWinner = (payload) => {
      if (!payload || payload.roomId !== roomCodeUpper) return;
      setFastBuzzWinner((prev) => {
        if (prev && prev.questionIndex === payload.questionIndex) return prev;
        return payload;
      });
    };

    const handlePauseBroadcast = ({ roomId, pausedByUid, pausedByName, pauseReason }) => {
      if (roomEngineRef.current !== 'firestore' || roomId !== roomCodeUpper) return;
      setDuelPauseInFirestore({
        roomId: roomCodeUpper,
        paused: true,
        pausedByUid,
        pausedByName,
        pauseReason,
      }).catch(() => {});
    };

    const handleResumeBroadcast = ({ roomId }) => {
      if (roomEngineRef.current !== 'firestore' || roomId !== roomCodeUpper) return;
      setDuelPauseInFirestore({ roomId: roomCodeUpper, paused: false }).catch(() => {});
    };

    const handleRandomMatched = ({ roomId, lobby }) => {
      if (!searchingActiveRef.current) return;
      clearSearchTimers();
      setSearchingOpponent(false);
      setRoomEngine('socket');
      hasRequestedStatus.current = true;
      lastHandledCreatedRoomRef.current = String(roomId || '').toUpperCase();
      setLobbyData(lobby);
      toast.success('Lawan ditemukan! Duel dimulai.');
      navigate(`/contest/1v1/lobby/${String(roomId || '').toUpperCase()}`);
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
    socket.on('duel_buzz_winner', handleFastBuzzWinner);
    socket.on('duel_pause_broadcast', handlePauseBroadcast);
    socket.on('duel_resume_broadcast', handleResumeBroadcast);
    socket.on('duel_random_matched', handleRandomMatched);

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
      socket.off('duel_buzz_winner', handleFastBuzzWinner);
      socket.off('duel_pause_broadcast', handlePauseBroadcast);
      socket.off('duel_resume_broadcast', handleResumeBroadcast);
      socket.off('duel_random_matched', handleRandomMatched);
    };
  }, [socket, navigate, enterCreatedRoom, roomCodeUpper, clearSearchTimers]);

  // Reset state ketika kembali ke menu utama `/contest/1v1` (kecuali local random match sedang berlangsung)
  useEffect(() => {
    if (roomCodeUpper || roomEngineRef.current === 'local') return;
    setLobbyData(null);
    setInviteStatusByUid({});
    setFastBuzzWinner(null);
    hasRequestedStatus.current = false;
    lastHandledCreatedRoomRef.current = '';
    lastChallengerUidRef.current = null;
    seenDeclineTsRef.current = {};
  }, [roomCodeUpper]);

  // Pastikan socket tersambung (dipakai khusus fallback socket)
  const ensureSocketConnected = useCallback(
    (timeoutMs = 4500) =>
      new Promise((resolve) => {
        if (!socket) {
          resolve(false);
          return;
        }
        if (socket.connected) {
          resolve(true);
          return;
        }
        let settled = false;
        const finish = (ok) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timerId);
          socket.off('connect', onConnect);
          resolve(ok);
        };
        const onConnect = () => finish(true);
        const timerId = window.setTimeout(() => finish(Boolean(socket.connected)), timeoutMs);
        socket.on('connect', onConnect);
        socket.connect();
      }),
    [socket]
  );

  // ==================== CREATE MATCH (FIRESTORE UTAMA + SOCKET FALLBACK) ====================
  const handleCreateRoom = async () => {
    if (creatingRoom) return;
    if (!currentUser?.uid) return toast.error('Silakan login terlebih dahulu.');

    setCreatingRoom(true);
    lastHandledCreatedRoomRef.current = '';

    const payload = {
      uid: currentUser.uid,
      name: currentUser.username || currentUser.name || 'Host',
      photoURL: currentUser.photoURL || '',
      subject: selectedSubject,
      subjectName: selectedSubjectMeta?.name || selectedSubject,
      level: selectedLevel,
      levelLabel: getCleanLevelLabel(selectedLevel),
      mode: selectedMode,
      questionCount,
    };

    try {
      const { roomId, lobby } = await createDuelRoomInFirestore(payload);
      if (socket?.connected) {
        socket.emit('duel_watch_room', {
          roomId,
          uid: currentUser.uid,
          name: payload.name,
          role: 'host',
          playing: false,
        });
      }
      enterCreatedRoom(roomId, lobby, 'firestore');
      return;
    } catch (fsError) {
      console.warn('Gagal buat room di Firestore, mencoba jalur Socket.IO:', fsError?.code || fsError?.message);
    }

    // Fallback ke Socket.IO bila Firestore rules `duelRooms` belum di-deploy
    const ready = await ensureSocketConnected(4000);
    if (!ready) {
      setCreatingRoom(false);
      toast.error('Gagal membuat room. Pastikan aturan Firestore terbaru sudah di-deploy atau server backend aktif.');
      return;
    }

    setRoomEngine('socket');
    if (createTimeoutRef.current) window.clearTimeout(createTimeoutRef.current);
    createTimeoutRef.current = window.setTimeout(() => {
      setCreatingRoom(false);
      toast.error('Pembuatan room melebihi batas waktu. Coba tekan Buat Match lagi.');
    }, 6000);

    socket.emit('create_room', payload, (ack) => {
      if (createTimeoutRef.current) {
        window.clearTimeout(createTimeoutRef.current);
        createTimeoutRef.current = null;
      }
      if (!ack?.ok) {
        setCreatingRoom(false);
        toast.error(ack?.message || 'Gagal membuat room duel.');
        return;
      }
      enterCreatedRoom(ack.roomId, ack.lobby, 'socket');
    });
  };

  // ==================== CARI LAWAN ACAK (ANTRIAN REAL-TIME + FALLBACK NATURAL) ====================
  const startLocalRandomMatch = useCallback(
    (questions) => {
      if (!currentUser?.uid || !Array.isArray(questions) || questions.length < 5) return;
      const myName = currentUser.username || currentUser.name || 'Kamu';
      const oppName =
        MATCH_OPPONENT_NAMES[Math.floor(Math.random() * MATCH_OPPONENT_NAMES.length)];
      const oppUid = `opp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const now = Date.now();
      const chosenQuestions = shuffleDuelQuestions(questions).slice(
        0,
        Math.min(questionCount, questions.length)
      );
      oppProfileRef.current = pickRandomOpponentProfile();

      clearOppTimers();
      setRoomEngine('local');
      setFastBuzzWinner(null);
      setLobbyData({
        roomId: `M${String(now).slice(-5)}`,
        status: 'playing',
        subject: selectedSubject,
        subjectName: selectedSubjectMeta?.name || selectedSubject,
        level: selectedLevel,
        levelLabel: getCleanLevelLabel(selectedLevel),
        mode: selectedMode,
        questionCount: chosenQuestions.length,
        host: {
          uid: currentUser.uid,
          name: myName,
          photoURL: currentUser.photoURL || '',
          isReady: true,
        },
        challenger: {
          uid: oppUid,
          name: oppName,
          photoURL: '',
          isReady: true,
        },
        match: {
          status: 'playing',
          questions: chosenQuestions,
          totalQuestions: chosenQuestions.length,
          currentIndex: 0,
          currentQuestion: chosenQuestions[0],
          scores: { [currentUser.uid]: 0, [oppUid]: 0 },
          correctCounts: { [currentUser.uid]: 0, [oppUid]: 0 },
          wrongCounts: { [currentUser.uid]: 0, [oppUid]: 0 },
          roundPhase: 'open',
          buzzedByUid: null,
          buzzedByName: null,
          attemptedUids: [],
          answers: {},
          answeredUids: [],
          lastReveal: null,
          roundEndsAt: selectedMode === 'cepat' ? now + DUEL_RACE_ROUND_MS : null,
          pausedByUid: null,
          pausedByName: null,
          pauseReason: null,
          pauseDeadlineAt: null,
          winnerUid: null,
          forfeitByUid: null,
          isDraw: false,
        },
      });
      toast.success(`Lawan ditemukan: ${oppName}!`);
    },
    [currentUser, questionCount, selectedSubject, selectedSubjectMeta, selectedLevel, selectedMode, clearOppTimers]
  );

  const handleCancelSearch = useCallback(() => {
    clearSearchTimers();
    setSearchingOpponent(false);
    setSearchElapsedSec(0);
    if (socket?.connected && currentUser?.uid) {
      socket.emit('duel_random_queue_leave', { uid: currentUser.uid });
    }
  }, [clearSearchTimers, socket, currentUser?.uid]);

  const handleFindRandomOpponent = async () => {
    if (searchingOpponent || creatingRoom) return;
    if (!currentUser?.uid) return toast.error('Silakan login terlebih dahulu.');

    setSearchingOpponent(true);
    setSearchElapsedSec(0);
    searchingActiveRef.current = true;

    try {
      const questions = await fetchDuelQuestionsForMatch({
        mapelId: selectedSubject,
        level: selectedLevel,
        count: questionCount,
      });
      if (!searchingActiveRef.current) return;
      pendingSearchQuestionsRef.current = questions;

      // Mulai hitung detik pencarian
      if (searchTickTimerRef.current) window.clearInterval(searchTickTimerRef.current);
      searchTickTimerRef.current = window.setInterval(() => {
        setSearchElapsedSec((prev) => prev + 1);
      }, 1000);

      const myName = currentUser.username || currentUser.name || 'Pemain';
      if (socket?.connected) {
        socket.emit(
          'duel_random_queue_join',
          {
            uid: currentUser.uid,
            name: myName,
            photoURL: currentUser.photoURL || '',
            subject: selectedSubject,
            subjectName: selectedSubjectMeta?.name || selectedSubject,
            level: selectedLevel,
            levelLabel: getCleanLevelLabel(selectedLevel),
            mode: selectedMode,
            questionCount,
            questions,
          },
          (ack) => {
            if (!searchingActiveRef.current) return;
            if (ack?.matched && ack.roomId && ack.lobby) {
              clearSearchTimers();
              setSearchingOpponent(false);
              setRoomEngine('socket');
              hasRequestedStatus.current = true;
              lastHandledCreatedRoomRef.current = String(ack.roomId).toUpperCase();
              setLobbyData(ack.lobby);
              toast.success('Lawan ditemukan! Duel dimulai.');
              navigate(`/contest/1v1/lobby/${String(ack.roomId).toUpperCase()}`);
            }
          }
        );
      }

      const waitMs = randomBetween(4200, 5600);
      if (searchFallbackTimerRef.current) window.clearTimeout(searchFallbackTimerRef.current);
      searchFallbackTimerRef.current = window.setTimeout(() => {
        if (!searchingActiveRef.current) return;
        clearSearchTimers();
        if (socket?.connected && currentUser?.uid) {
          socket.emit('duel_random_queue_leave', { uid: currentUser.uid });
        }
        setSearchingOpponent(false);
        startLocalRandomMatch(pendingSearchQuestionsRef.current);
      }, waitMs);
    } catch (error) {
      clearSearchTimers();
      setSearchingOpponent(false);
      toast.error(error?.message || 'Gagal menyiapkan soal untuk pertandingan.');
    }
  };

  // ==================== JOIN MATCH (FIRESTORE UTAMA + SOCKET FALLBACK) ====================
  const handleJoinRoom = async () => {
    if (joiningRoom) return;
    const cleanCode = inputRoomCode.trim().toUpperCase();
    if (cleanCode.length < 4) return toast.error('Masukkan kode room yang valid.');
    if (!currentUser?.uid) return toast.error('Silakan login terlebih dahulu.');

    setJoiningRoom(true);
    try {
      const { roomId, lobby } = await joinDuelRoomInFirestore({
        roomId: cleanCode,
        uid: currentUser.uid,
        name: currentUser.username || currentUser.name || 'Penantang',
        photoURL: currentUser.photoURL || '',
      });
      setRoomEngine('firestore');
      setLobbyData(lobby);
      setJoiningRoom(false);
      hasRequestedStatus.current = true;
      navigate(`/contest/1v1/lobby/${roomId}`);
      return;
    } catch (fsError) {
      const msg = fsError?.message || '';
      if (
        msg.includes('sudah penuh') ||
        msg.includes('sudah dimulai')
      ) {
        setJoiningRoom(false);
        toast.error(msg);
        return;
      }
    }

    // Fallback ke Socket.IO
    const ready = await ensureSocketConnected(4000);
    if (!ready) {
      setJoiningRoom(false);
      toast.error('Kode room tidak ditemukan atau sudah berakhir.');
      return;
    }

    setRoomEngine('socket');
    if (joinTimeoutRef.current) window.clearTimeout(joinTimeoutRef.current);
    joinTimeoutRef.current = window.setTimeout(() => {
      setJoiningRoom(false);
      toast.error('Kode room tidak ditemukan atau sudah berakhir.');
    }, 5500);

    socket.emit(
      'join_room',
      {
        roomId: cleanCode,
        uid: currentUser.uid,
        name: currentUser.username || currentUser.name || 'Penantang',
        photoURL: currentUser.photoURL || '',
      },
      (ack) => {
        if (joinTimeoutRef.current) {
          window.clearTimeout(joinTimeoutRef.current);
          joinTimeoutRef.current = null;
        }
        setJoiningRoom(false);
        if (!ack?.ok) {
          toast.error(ack?.message || 'Kode room tidak ditemukan.');
          return;
        }
        hasRequestedStatus.current = true;
        if (ack.lobby) setLobbyData(ack.lobby);
        navigate(`/contest/1v1/lobby/${ack.roomId || cleanCode}`);
      }
    );
  };

  const handlePasteRoomCode = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const matchCode = String(text || '')
        .toUpperCase()
        .match(/[A-Z0-9]{4,6}/);
      if (matchCode) {
        setInputRoomCode(matchCode[0].slice(0, 6));
        toast.success('Kode room ditempel!');
      } else {
        toast.error('Tidak ada kode room di clipboard.');
      }
    } catch {
      toast.error('Akses clipboard ditolak browser.');
    }
  };

  // Kirim undangan lewat Socket.IO & Firestore sekaligus agar cepat & pasti masuk
  const handleInviteFriend = async (friend) => {
    if (!currentUser?.uid || !roomCodeUpper || !friend?.uid) return;
    const senderName = currentUser.username || currentUser.name || 'Host';
    const senderPhoto = currentUser.photoURL || '';

    if (socket?.connected) {
      socket.emit('duel_invite_send', {
        roomId: roomCodeUpper,
        senderUid: currentUser.uid,
        senderName,
        senderPhoto,
        recipientUid: friend.uid,
      });
    }

    try {
      await sendDuelInviteInFirestore({
        roomId: roomCodeUpper,
        senderUid: currentUser.uid,
        senderName,
        senderPhoto,
        recipientUid: friend.uid,
        subject: lobbyData?.subject || selectedSubject,
        subjectName: lobbyData?.subjectName || selectedSubjectMeta?.name,
        levelLabel: lobbyData?.levelLabel || getCleanLevelLabel(selectedLevel),
        mode: lobbyData?.mode || selectedMode,
        questionCount: lobbyData?.questionCount || questionCount,
      });
      setInviteStatusByUid((prev) => ({
        ...prev,
        [friend.uid]: { status: 'sent', reason: '' },
      }));
      if (!socket?.connected) {
        toast.success('Undangan duel terkirim!');
      }
    } catch {
      if (!socket?.connected) {
        toast.error('Gagal mengirim undangan.');
      }
    }
  };

  const markCopied = (type, message) => {
    setCopiedType(type);
    toast.success(message);
    if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => setCopiedType(''), 2000);
  };

  const handleCopyCode = () => {
    if (!roomCodeUpper) return;
    navigator.clipboard?.writeText(roomCodeUpper).catch(() => {});
    markCopied('code', 'Kode room berhasil disalin!');
  };

  const handleCopyLink = () => {
    if (!roomCodeUpper) return;
    const url = `${window.location.origin}/contest/1v1/lobby/${roomCodeUpper}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    markCopied('link', 'Link room berhasil disalin!');
  };

  const handleStartMatch = async () => {
    if (!lobbyData?.challenger) {
      return toast.error('Tunggu lawan bergabung dulu.');
    }
    if (!currentUser?.uid) return;

    setStartingMatch(true);
    try {
      const questions = await fetchDuelQuestionsForMatch({
        mapelId: lobbyData.subject,
        level: lobbyData.level,
        count: lobbyData.questionCount || 5,
      });

      if (roomEngine === 'firestore') {
        await startDuelMatchInFirestore({
          roomId: roomCodeUpper,
          hostUid: currentUser.uid,
          questions,
        });
        if (socket?.connected) {
          socket.emit('duel_clear_buzz', { roomId: roomCodeUpper });
        }
        toast.success('Duel dimulai!');
      } else if (socket) {
        socket.emit('start_game_trigger', {
          roomId: roomCodeUpper,
          uid: currentUser.uid,
          questions,
        });
      }
    } catch (error) {
      setStartingMatch(false);
      toast.error(error?.message || 'Gagal mengambil soal dari Firestore.');
    }
  };

  // ==================== TOMBOL REBUT SOAL (SUPER CEPAT: SOCKET + FIRESTORE ATOMIC + LOCAL) ====================
  const handleBuzz = useCallback(async () => {
    if (!currentUser?.uid || !match || buzzInFlightRef.current) return;
    if (match.status !== 'playing' || match.roundPhase !== 'open') return;

    const myName = currentUser.username || currentUser.name || 'Pemain';
    const qIndex = match.currentIndex;

    if (roomEngine === 'local') {
      clearOppTimers();
      setLobbyData((prev) => {
        if (!prev?.match || prev.match.status !== 'playing' || prev.match.roundPhase !== 'open') return prev;
        if (prev.match.currentIndex !== qIndex) return prev;
        if ((prev.match.attemptedUids || []).includes(currentUser.uid)) return prev;
        return {
          ...prev,
          match: {
            ...prev.match,
            roundPhase: 'buzzed',
            buzzedByUid: currentUser.uid,
            buzzedByName: myName,
            roundEndsAt: Date.now() + DUEL_BUZZ_ANSWER_MS,
          },
        };
      });
      return;
    }

    if (!roomCodeUpper) return;
    buzzInFlightRef.current = true;

    if (roomEngine === 'socket' && socket) {
      socket.emit('duel_buzz', {
        roomId: roomCodeUpper,
        uid: currentUser.uid,
        questionIndex: qIndex,
      });
      buzzInFlightRef.current = false;
      return;
    }

    // 1. Cek kecepatan sub-milidetik di Socket.IO terlebih dahulu bila terkoneksi
    if (socket?.connected) {
      const fastRes = await new Promise((resolve) => {
        const timer = window.setTimeout(() => resolve({ won: true, timeout: true }), 450);
        socket.emit(
          'duel_buzz_fast',
          { roomId: roomCodeUpper, uid: currentUser.uid, name: myName, questionIndex: qIndex },
          (ack) => {
            window.clearTimeout(timer);
            resolve(ack || { won: false });
          }
        );
      });
      if (!fastRes?.won) {
        buzzInFlightRef.current = false;
        return;
      }
      setFastBuzzWinner({
        questionIndex: qIndex,
        winnerUid: currentUser.uid,
        winnerName: myName,
      });
    }

    // 2. Kunci secara atomik di Firestore sebagai sumber kebenaran bersama
    try {
      await buzzDuelInFirestore({
        roomId: roomCodeUpper,
        uid: currentUser.uid,
        name: myName,
        questionIndex: qIndex,
      });
    } catch {
      // Abaikan bila sudah terkunci lebih dulu oleh lawan
    } finally {
      buzzInFlightRef.current = false;
    }
  }, [socket, currentUser?.uid, currentUser?.username, currentUser?.name, roomCodeUpper, match, roomEngine, clearOppTimers]);

  const handleSubmitAnswer = useCallback(
    async (answerText) => {
      if (!currentUser?.uid || !match) return;
      const submitted = String(answerText ?? '').trim();
      if (!submitted) return;

      if (roomEngine === 'local') {
        setLobbyData((prev) => {
          if (!prev?.match || prev.match.status !== 'playing') return prev;
          const m = prev.match;
          const currentQ = m.questions[m.currentIndex];
          const myPlayer = prev.host;
          const oppPlayer = prev.challenger;
          if (!currentQ || !myPlayer || !oppPlayer) return prev;

          const isCorrect =
            currentQ.inputType === 'choice'
              ? submitted === String(currentQ.correctAnswer)
              : normalizeDuelAnswer(submitted) === normalizeDuelAnswer(currentQ.correctAnswer);
          const displayAnswer =
            currentQ.inputType === 'choice'
              ? currentQ.options?.[Number(submitted)] || submitted
              : submitted;

          const scores = { ...(m.scores || {}) };
          const correctCounts = { ...(m.correctCounts || {}) };
          const wrongCounts = { ...(m.wrongCounts || {}) };
          const answers = { ...(m.answers || {}) };
          const attemptedUids = [...(m.attemptedUids || [])];

          if (prev.mode === 'rebutan') {
            if (m.roundPhase !== 'buzzed' || m.buzzedByUid !== myPlayer.uid) return prev;
            if (isCorrect) {
              scores[myPlayer.uid] = Number(scores[myPlayer.uid] || 0) + DUEL_POINTS_CORRECT;
              correctCounts[myPlayer.uid] = Number(correctCounts[myPlayer.uid] || 0) + 1;
              answers[myPlayer.uid] = { answer: displayAnswer, isCorrect: true, delta: DUEL_POINTS_CORRECT };
              return {
                ...prev,
                match: {
                  ...m,
                  scores,
                  correctCounts,
                  answers,
                  answeredUids: Object.keys(answers),
                  roundPhase: 'reveal',
                  roundEndsAt: null,
                  lastReveal: computeLocalReveal(
                    currentQ,
                    answers,
                    `${myPlayer.name} menjawab benar! (+${DUEL_POINTS_CORRECT})`
                  ),
                },
              };
            }
            scores[myPlayer.uid] = Number(scores[myPlayer.uid] || 0) - DUEL_POINTS_WRONG;
            wrongCounts[myPlayer.uid] = Number(wrongCounts[myPlayer.uid] || 0) + 1;
            answers[myPlayer.uid] = { answer: displayAnswer, isCorrect: false, delta: -DUEL_POINTS_WRONG };
            if (!attemptedUids.includes(myPlayer.uid)) attemptedUids.push(myPlayer.uid);

            if (!attemptedUids.includes(oppPlayer.uid)) {
              return {
                ...prev,
                match: {
                  ...m,
                  scores,
                  wrongCounts,
                  answers,
                  answeredUids: Object.keys(answers),
                  attemptedUids,
                  buzzedByUid: oppPlayer.uid,
                  buzzedByName: oppPlayer.name,
                  roundEndsAt: Date.now() + DUEL_BUZZ_ANSWER_MS,
                },
              };
            }
            return {
              ...prev,
              match: {
                ...m,
                scores,
                wrongCounts,
                answers,
                answeredUids: Object.keys(answers),
                attemptedUids,
                roundPhase: 'reveal',
                roundEndsAt: null,
                lastReveal: computeLocalReveal(currentQ, answers, 'Kedua pemain belum tepat.'),
              },
            };
          }

          // Mode Cepat-Cepatan
          if (m.roundPhase !== 'open' || answers[myPlayer.uid]) return prev;
          const delta = isCorrect ? DUEL_POINTS_CORRECT : -DUEL_POINTS_WRONG;
          scores[myPlayer.uid] = Number(scores[myPlayer.uid] || 0) + delta;
          if (isCorrect) correctCounts[myPlayer.uid] = Number(correctCounts[myPlayer.uid] || 0) + 1;
          else wrongCounts[myPlayer.uid] = Number(wrongCounts[myPlayer.uid] || 0) + 1;
          answers[myPlayer.uid] = { answer: displayAnswer, isCorrect, delta };

          const answeredUids = Object.keys(answers);
          const allAnswered = answeredUids.length >= 2;
          return {
            ...prev,
            match: {
              ...m,
              scores,
              correctCounts,
              wrongCounts,
              answers,
              answeredUids,
              ...(allAnswered
                ? {
                    roundPhase: 'reveal',
                    roundEndsAt: null,
                    lastReveal: computeLocalReveal(currentQ, answers, 'Kedua pemain sudah menjawab!'),
                  }
                : {}),
            },
          };
        });
        return;
      }

      if (!roomCodeUpper) return;

      if (roomEngine === 'socket' && socket) {
        socket.emit('duel_submit_answer', {
          roomId: roomCodeUpper,
          uid: currentUser.uid,
          questionIndex: match.currentIndex,
          answerText: submitted,
        });
        return;
      }

      try {
        const res = await submitDuelAnswerInFirestore({
          roomId: roomCodeUpper,
          uid: currentUser.uid,
          questionIndex: match.currentIndex,
          answerText: submitted,
        });
        if (res?.reboundToUid && socket?.connected) {
          socket.emit('duel_clear_buzz', {
            roomId: roomCodeUpper,
            questionIndex: match.currentIndex,
          });
          setFastBuzzWinner(null);
        }
      } catch {
        toast.error('Gagal mengirim jawaban, coba lagi.');
      }
    },
    [socket, currentUser?.uid, roomCodeUpper, match, roomEngine]
  );

  const handleLeaveFinished = async (targetPath) => {
    clearOppTimers();
    if (finishDeleteTimerRef.current) {
      window.clearTimeout(finishDeleteTimerRef.current);
      finishDeleteTimerRef.current = null;
    }
    if (roomEngine === 'firestore' && roomCodeUpper) {
      await deleteDuelRoomInFirestore(roomCodeUpper);
    }
    clearActiveDuelSession(roomCodeUpper);
    setRoomEngine('firestore');
    setLobbyData(null);
    lastHandledCreatedRoomRef.current = '';
    hasRequestedStatus.current = false;
    navigate(targetPath);
  };

  const handleConfirmExit = async () => {
    setShowExitModal(false);
    clearOppTimers();
    const isHost = lobbyData?.host?.uid === currentUser?.uid;
    if (roomEngine === 'local') {
      setRoomEngine('firestore');
      setLobbyData(null);
      navigate('/contest/1v1');
      return;
    }
    if (roomEngine === 'firestore' && roomCodeUpper && currentUser?.uid) {
      if (socket?.connected) {
        socket.emit('duel_unwatch_room', { roomId: roomCodeUpper, uid: currentUser.uid });
      }
      await leaveDuelRoomInFirestore({ roomId: roomCodeUpper, uid: currentUser.uid });
    } else if (socket && roomCodeUpper) {
      if (isHost) {
        socket.emit('host_leave_room', { roomId: roomCodeUpper });
      } else {
        socket.emit('challenger_leave_room', { roomId: roomCodeUpper });
      }
    }
    clearActiveDuelSession(roomCodeUpper);
    setLobbyData(null);
    lastHandledCreatedRoomRef.current = '';
    hasRequestedStatus.current = false;
    navigate('/contest/1v1');
  };

  const renderAvatar = (player, fallbackChar, sizeClass = '') => (
    <div className={`${styles.avatarBox} ${sizeClass}`}>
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
            {isDraw ? 'Hasil Seri!' : didWin ? 'Kamu Menang!' : 'Tetap Semangat!'}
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
              {renderAvatar(host?.uid === myUid ? host : chal, 'K', styles.avatarLg)}
              <span className={styles.finalName}>Kamu</span>
              <strong className={styles.finalScore}>{myScore}</strong>
              <span className={styles.finalStat}>
                {match.correctCounts?.[myUid] || 0} benar · {match.wrongCounts?.[myUid] || 0} salah
              </span>
            </div>
            <span className={styles.finalVs}>VS</span>
            <div className={styles.finalPlayerCol}>
              {renderAvatar(opponent, 'L', styles.avatarLg)}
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
              onClick={() => handleLeaveFinished('/dashboard')}
            >
              Beranda
            </button>
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={() => handleLeaveFinished('/contest/1v1')}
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
    const effectiveBuzzUid =
      match.roundPhase === 'buzzed'
        ? match.buzzedByUid
        : fastBuzzWinner?.questionIndex === match.currentIndex
          ? fastBuzzWinner.winnerUid
          : null;
    const effectiveBuzzName =
      match.roundPhase === 'buzzed'
        ? match.buzzedByName
        : fastBuzzWinner?.questionIndex === match.currentIndex
          ? fastBuzzWinner.winnerName
          : null;
    const myBuzz = effectiveBuzzUid === myUid;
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
      (isRebutan ? myBuzz : match.roundPhase === 'open' && !alreadyAnswered);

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
              Soal {match.currentIndex + 1} / {match.totalQuestions}
            </span>
            <small>{isRebutan ? 'Rebutan · +10 / -5' : 'Cepat-Cepatan · +10 / -5'}</small>
          </div>
          {roundSecondsLeft !== null ? (
            <span className={`${styles.timerChip} ${roundSecondsLeft <= 10 ? styles.timerDanger : ''}`}>
              <FaStopwatch aria-hidden="true" /> {roundSecondsLeft}d
            </span>
          ) : (
            <span className={styles.timerChipMuted}>
              <FaBolt aria-hidden="true" /> Duel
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
                    <span>
                      {p.uid === myUid ? 'Kamu' : p.name}: {entry.answer}
                    </span>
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
            {match.roundPhase === 'open' && !effectiveBuzzUid && !alreadyAttempted ? (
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
                  {effectiveBuzzName
                    ? `${effectiveBuzzName} sedang menjawab...`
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
              key={`${match.currentIndex}-${effectiveBuzzUid || 'race'}`}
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
    const isLoadingLobby = !lobbyData;
    const SubjectIcon = getSubjectIcon(lobbyData?.subject || selectedSubject);

    return (
      <div className={styles.page}>
        {/* Header Arena */}
        <div className={styles.lobbyHero}>
          <div className={styles.heroGlow} aria-hidden="true" />
          <div className={styles.heroTopRow}>
            <button
              type="button"
              className={styles.heroBackBtn}
              onClick={() => setShowExitModal(true)}
              aria-label="Kembali"
            >
              <FaArrowLeft aria-hidden="true" />
            </button>
            <div className={styles.heroTitleWrap}>
              <h1 className={styles.heroTitle}>Ruang Duel 1v1</h1>
              <p className={styles.heroSubtitle}>
                {isLoadingLobby
                  ? 'Menyinkronkan ruang pertandingan...'
                  : 'Ajak temanmu masuk untuk segera bertanding'}
              </p>
            </div>
          </div>

          {/* Info aturan duel ringkas */}
          <div className={styles.ruleStrip}>
            <span className={styles.ruleItem}>
              <SubjectIcon aria-hidden="true" /> {lobbyData?.subjectName || selectedSubjectMeta?.name}
            </span>
            <span className={styles.ruleDot} aria-hidden="true" />
            <span className={styles.ruleItem}>
              {getCleanLevelLabel(lobbyData?.level || selectedLevel)}
            </span>
            <span className={styles.ruleDot} aria-hidden="true" />
            <span className={styles.ruleItem}>
              {lobbyData?.mode === 'cepat' ? 'Cepat-Cepatan' : 'Rebutan Soal'}
            </span>
            <span className={styles.ruleDot} aria-hidden="true" />
            <span className={styles.ruleItem}>{lobbyData?.questionCount || questionCount} Soal</span>
          </div>
        </div>

        {/* Tiket Kode Room */}
        <div className={styles.codeTicket}>
          <div className={styles.codeTicketLeft}>
            <span className={styles.codeLabel}>KODE ROOM DUEL</span>
            <strong className={styles.codeText}>{activeRoomDisplay}</strong>
          </div>
          <div className={styles.codeActions}>
            <button
              type="button"
              className={`${styles.copyActionBtn} ${copiedType === 'code' ? styles.copyActionDone : ''}`}
              onClick={handleCopyCode}
            >
              {copiedType === 'code' ? <FaCheck aria-hidden="true" /> : <FaCopy aria-hidden="true" />}
              <span>{copiedType === 'code' ? 'Tersalin' : 'Kode'}</span>
            </button>
            <button
              type="button"
              className={`${styles.copyActionBtn} ${styles.copyActionPrimary} ${copiedType === 'link' ? styles.copyActionDone : ''}`}
              onClick={handleCopyLink}
            >
              {copiedType === 'link' ? <FaCheck aria-hidden="true" /> : <FaLink aria-hidden="true" />}
              <span>{copiedType === 'link' ? 'Tersalin' : 'Link'}</span>
            </button>
          </div>
        </div>

        {/* Panggung VS Arena */}
        <div className={styles.vsStage}>
          <div className={styles.vsStageGlowLeft} aria-hidden="true" />
          <div className={styles.vsStageGlowRight} aria-hidden="true" />

          <div className={styles.vsSlot}>
            <div className={styles.avatarRingHost}>
              {renderAvatar(lobbyData?.host, 'H', styles.avatarXl)}
            </div>
            <span className={styles.slotRoleHost}>
              <FaCrown aria-hidden="true" /> HOST
            </span>
            <strong className={styles.slotNameLight}>
              {lobbyData?.host?.name || 'Memuat...'}
            </strong>
            <span className={styles.slotReadyTag}>Siap bertanding</span>
          </div>

          <div className={styles.vsCenterCol}>
            <span className={styles.vsLine} aria-hidden="true" />
            <div className={styles.vsEmblem}>VS</div>
            <span className={styles.vsLine} aria-hidden="true" />
          </div>

          <div className={styles.vsSlot}>
            {lobbyData?.challenger ? (
              <>
                <div className={styles.avatarRingChallenger}>
                  {renderAvatar(lobbyData.challenger, 'L', styles.avatarXl)}
                </div>
                <span className={styles.slotRoleChal}>
                  <FaBolt aria-hidden="true" /> LAWAN
                </span>
                <strong className={styles.slotNameLight}>{lobbyData.challenger.name}</strong>
                <span className={styles.slotReadyTag}>Sudah bergabung</span>
              </>
            ) : (
              <>
                <div className={styles.radarWaitWrap}>
                  <span className={styles.radarRing} aria-hidden="true" />
                  <span className={`${styles.radarRing} ${styles.radarRingDelay}`} aria-hidden="true" />
                  <div className={styles.emptyAvatarCircle}>
                    <FaHourglassHalf className={styles.spinIcon} aria-hidden="true" />
                  </div>
                </div>
                <span className={styles.slotRoleWait}>SLOT LAWAN</span>
                <strong className={styles.slotNameWait}>Menunggu lawan...</strong>
                <span className={styles.slotHintWait}>Undang teman di bawah</span>
              </>
            )}
          </div>
        </div>

        {/* Panel Daftar Teman Mutual Online */}
        {isHost && !lobbyData?.challenger && (
          <div className={styles.invitePanel}>
            <div className={styles.inviteHeader}>
              <div className={styles.inviteHeaderIcon}>
                <FaUserPlus aria-hidden="true" />
              </div>
              <div>
                <h3>Undang Teman Online</h3>
                <p>
                  {onlineMutualFriends.length} teman saling follow aktif · refresh otomatis
                </p>
              </div>
            </div>
            {onlineMutualFriends.length === 0 ? (
              <div className={styles.inviteEmptyBox}>
                <p>
                  Belum ada teman mutual yang sedang online saat ini. Kamu tetap bisa membagikan{' '}
                  <strong>kode room</strong> atau <strong>link</strong> di atas!
                </p>
              </div>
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
                          <span className={styles.onlineLabel}>Sedang online</span>
                        )}
                      </div>
                      <button
                        type="button"
                        className={`${styles.inviteBtn} ${inv?.status === 'sent' ? styles.inviteBtnSent : ''}`}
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

        {/* Info singkat sistem fair-play */}
        <div className={styles.fairPlayNote}>
          <FaShieldHalved aria-hidden="true" />
          <span>Auto-pause real-time aktif jika salah satu pemain lag atau keluar tab.</span>
        </div>

        {/* Tombol Mulai Duel */}
        <div className={styles.lobbyBottomAction}>
          {isHost ? (
            <button
              type="button"
              className={styles.primaryCtaBtn}
              disabled={!lobbyData?.challenger || startingMatch}
              onClick={handleStartMatch}
            >
              {startingMatch ? (
                <FaSpinner className={styles.spinFast} aria-hidden="true" />
              ) : (
                <FaGamepad aria-hidden="true" />
              )}
              <span>
                {startingMatch
                  ? 'Menyiapkan Soal...'
                  : lobbyData?.challenger
                    ? 'Mulai Duel Sekarang!'
                    : 'Menunggu Lawan Bergabung'}
              </span>
            </button>
          ) : (
            <div className={styles.waitingStrip}>
              <FaHourglassHalf className={styles.spinIcon} aria-hidden="true" />
              <span>Kamu siap! Menunggu Host memulai duel...</span>
            </div>
          )}
        </div>

        <ConfirmExitModal
          open={showExitModal}
          title="Keluar dari Lobby?"
          message={
            isHost
              ? 'Room akan dihapus otomatis jika Host keluar dari lobby.'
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
      {/* Hero Banner Duel 1v1 */}
      <div className={styles.menuHero}>
        <div className={styles.heroGlow} aria-hidden="true" />
        <div className={styles.heroTopRow}>
          <button
            type="button"
            className={styles.heroBackBtn}
            onClick={() => navigate('/dashboard')}
            aria-label="Kembali ke beranda"
          >
            <FaArrowLeft aria-hidden="true" />
          </button>
          <div className={styles.heroTitleWrap}>
            <h1 className={styles.heroTitle}>Duel 1v1</h1>
            <p className={styles.heroSubtitle}>Tantang teman adu cepat & tepat real-time</p>
          </div>
          <div className={styles.heroIconTile} aria-hidden="true">
            <FaTrophy />
          </div>
        </div>
        <div className={styles.heroMiniRules}>
          <span>Benar +10</span>
          <span className={styles.ruleDot} aria-hidden="true" />
          <span>Salah -5</span>
          <span className={styles.ruleDot} aria-hidden="true" />
          <span>Input Kustom</span>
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
          <FaGamepad aria-hidden="true" />
          <span>Create Match</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={menuTab === 'join'}
          className={`${styles.menuTabBtn} ${menuTab === 'join' ? styles.menuTabActive : ''}`}
          onClick={() => setMenuTab('join')}
        >
          <FaRightToBracket aria-hidden="true" />
          <span>Join Match</span>
        </button>
      </div>

      {menuTab === 'create' ? (
        <div className={styles.panelCard}>
          {/* 1. Kategori Jalur Belajar */}
          <div className={styles.formField}>
            <span className={styles.fieldLabel}>1. Kategori Soal</span>
            <div className={styles.levelGrid}>
              {DUEL_LEVEL_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = selectedLevel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={`${styles.levelCard} ${active ? styles.levelCardActive : ''}`}
                    onClick={() => setSelectedLevel(opt.id)}
                  >
                    <span className={styles.levelIconBox} aria-hidden="true">
                      <Icon />
                    </span>
                    <div className={styles.levelTextCol}>
                      <strong>{opt.label}</strong>
                      <span>{opt.desc}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Mata Pelajaran */}
          <div className={styles.formField}>
            <span className={styles.fieldLabel}>2. Mata Pelajaran</span>
            <div className={styles.subjectGrid}>
              {subjectsList.map((sub) => {
                const Icon = getSubjectIcon(sub.id);
                const active = selectedSubject === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    className={`${styles.subjectCard} ${active ? styles.subjectCardActive : ''}`}
                    onClick={() => setSelectedSubject(sub.id)}
                  >
                    <span className={styles.subjectIcon} aria-hidden="true">
                      <Icon />
                    </span>
                    <strong className={styles.subjectCode}>{sub.id}</strong>
                    <span className={styles.subjectName}>{sub.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Jumlah Soal (5 - 10) */}
          <div className={styles.formField}>
            <div className={styles.fieldLabelRow}>
              <span className={styles.fieldLabel}>3. Jumlah Soal</span>
              <span className={styles.fieldValueHint}>{questionCount} Soal</span>
            </div>
            <div className={styles.countGrid}>
              {QUESTION_COUNT_OPTIONS.map((num) => (
                <button
                  key={num}
                  type="button"
                  className={`${styles.countBtn} ${questionCount === num ? styles.countBtnActive : ''}`}
                  onClick={() => setQuestionCount(num)}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>

          {/* 4. Sistem Permainan */}
          <div className={styles.formField}>
            <span className={styles.fieldLabel}>4. Sistem Permainan</span>
            <div className={styles.modeGrid}>
              <button
                type="button"
                className={`${styles.modeCard} ${selectedMode === 'rebutan' ? styles.modeCardActive : ''}`}
                onClick={() => setSelectedMode('rebutan')}
              >
                <div className={styles.modeTop}>
                  <span className={styles.modeIconBox} aria-hidden="true">
                    <FaBolt />
                  </span>
                  <span className={styles.modeScoreTag}>+10 / -5</span>
                </div>
                <strong>Rebutan Soal</strong>
                <span>Siapa cepat klik tombol langsung jawab</span>
              </button>
              <button
                type="button"
                className={`${styles.modeCard} ${selectedMode === 'cepat' ? styles.modeCardActive : ''}`}
                onClick={() => setSelectedMode('cepat')}
              >
                <div className={styles.modeTop}>
                  <span className={styles.modeIconBox} aria-hidden="true">
                    <FaStopwatch />
                  </span>
                  <span className={styles.modeScoreTag}>+10 / -5</span>
                </div>
                <strong>Cepat-Cepatan</strong>
                <span>Jawab barengan, poin tertinggi menang</span>
              </button>
            </div>
          </div>

          {/* Ringkasan sebelum buat room */}
          <div className={styles.summaryBar}>
            <span>
              <strong>{selectedSubjectMeta?.name}</strong> · {getCleanLevelLabel(selectedLevel)} ·{' '}
              {questionCount} Soal · {selectedMode === 'rebutan' ? 'Rebutan' : 'Cepat-Cepatan'}
            </span>
          </div>

          <div className={styles.createActionStack}>
            <button
              type="button"
              className={styles.primaryCtaBtn}
              disabled={creatingRoom || searchingOpponent}
              onClick={handleCreateRoom}
            >
              {creatingRoom ? (
                <FaSpinner className={styles.spinFast} aria-hidden="true" />
              ) : (
                <FaGamepad aria-hidden="true" />
              )}
              <span>{creatingRoom ? 'Membuat Room Duel...' : 'Buat Match Sekarang'}</span>
            </button>

            <button
              type="button"
              className={styles.randomMatchBtn}
              disabled={creatingRoom || searchingOpponent}
              onClick={handleFindRandomOpponent}
            >
              <FaMagnifyingGlass aria-hidden="true" />
              <span>Cari Lawan Acak</span>
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.panelCard}>
          <div className={styles.joinIntro}>
            <div className={styles.joinIconCircle} aria-hidden="true">
              <FaBolt />
            </div>
            <h3>Masukkan Kode Room</h3>
            <p>Minta 6 karakter kode room dari teman yang membuat pertandingan</p>
          </div>

          <div className={styles.codeInputWrap}>
            <input
              id="duel-join-code"
              type="text"
              className={styles.codeInput}
              placeholder="ABC123"
              maxLength={6}
              value={inputRoomCode}
              onChange={(e) =>
                setInputRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' && inputRoomCode.trim().length >= 4) {
                  handleJoinRoom();
                }
              }}
            />
            <button
              type="button"
              className={styles.pasteBtn}
              onClick={handlePasteRoomCode}
              aria-label="Tempel kode room"
              title="Tempel dari clipboard"
            >
              <FaPaste aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            className={styles.primaryCtaBtn}
            disabled={inputRoomCode.trim().length < 4 || joiningRoom}
            onClick={handleJoinRoom}
          >
            {joiningRoom ? (
              <FaSpinner className={styles.spinFast} aria-hidden="true" />
            ) : (
              <FaRightToBracket aria-hidden="true" />
            )}
            <span>{joiningRoom ? 'Bergabung...' : 'Gabung Match'}</span>
          </button>
        </div>
      )}

      {/* Overlay Pencarian Lawan Acak */}
      {searchingOpponent && (
        <div className={styles.searchOverlay} role="dialog" aria-modal="true" aria-label="Mencari lawan">
          <div className={styles.searchCard}>
            <div className={styles.searchRadarWrap}>
              <span className={styles.searchRadarRing} aria-hidden="true" />
              <span className={`${styles.searchRadarRing} ${styles.searchRadarRingDelay}`} aria-hidden="true" />
              <div className={styles.searchAvatarCore}>
                <FaMagnifyingGlass aria-hidden="true" />
              </div>
            </div>
            <h3>Mencari Lawan...</h3>
            <p>
              {selectedSubjectMeta?.name} · {getCleanLevelLabel(selectedLevel)} ·{' '}
              {selectedMode === 'rebutan' ? 'Rebutan' : 'Cepat-Cepatan'}
            </p>
            <span className={styles.searchTimerTag}>{searchElapsedSec} detik</span>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={handleCancelSearch}
            >
              Batal
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default QuizLobby;
