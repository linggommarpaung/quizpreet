// client/src/services/duelRoomService.js
// Penyimpanan real-time ruang Duel 1v1 di Firestore (`duelRooms/{roomId}`) +
// pelacakan sesi aktif di localStorage agar room otomatis dihapus saat game selesai
// atau saat pengguna keluar tiba-tiba dari room.

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../config/firebaseConfig';
import { normalizeDuelAnswer } from './duelQuestionService';

const ACTIVE_DUEL_STORAGE_KEY = 'qp_active_duel_room';
export const DUEL_POINTS_CORRECT = 10;
export const DUEL_POINTS_WRONG = 5;
export const DUEL_REVEAL_DELAY_MS = 2200;
export const DUEL_BUZZ_ANSWER_MS = 60000;
export const DUEL_RACE_ROUND_MS = 60000;
export const DUEL_PAUSE_GRACE_MS = 25000;

const ROOM_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export const generateDuelRoomId = () => {
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += ROOM_CHARS.charAt(Math.floor(Math.random() * ROOM_CHARS.length));
  }
  return out;
};

// ==================== LOCAL STORAGE SESSION TRACKING ====================

export const saveActiveDuelSession = ({ roomId, role, uid }) => {
  if (!roomId || !uid) return;
  try {
    localStorage.setItem(
      ACTIVE_DUEL_STORAGE_KEY,
      JSON.stringify({
        roomId: String(roomId).trim().toUpperCase(),
        role: role === 'host' ? 'host' : 'challenger',
        uid: String(uid),
        savedAt: Date.now(),
      })
    );
  } catch {
    // Abaikan bila localStorage tidak tersedia
  }
};

export const readActiveDuelSession = () => {
  try {
    const raw = localStorage.getItem(ACTIVE_DUEL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.roomId || !parsed?.uid) return null;
    return {
      roomId: String(parsed.roomId).trim().toUpperCase(),
      role: parsed.role === 'host' ? 'host' : 'challenger',
      uid: String(parsed.uid),
      savedAt: Number(parsed.savedAt) || 0,
    };
  } catch {
    return null;
  }
};

export const clearActiveDuelSession = (roomIdFilter = '') => {
  try {
    if (!roomIdFilter) {
      localStorage.removeItem(ACTIVE_DUEL_STORAGE_KEY);
      return;
    }
    const existing = readActiveDuelSession();
    if (!existing || existing.roomId === String(roomIdFilter).trim().toUpperCase()) {
      localStorage.removeItem(ACTIVE_DUEL_STORAGE_KEY);
    }
  } catch {
    // Abaikan
  }
};

// ==================== ROOM LIFECYCLE (CREATE / JOIN / DELETE) ====================

export const createDuelRoomInFirestore = async ({
  uid,
  name,
  photoURL = '',
  subject = 'MTK',
  subjectName = 'Matematika',
  level = 'semua',
  levelLabel = 'Semua Jalur',
  mode = 'rebutan',
  questionCount = 5,
}) => {
  if (!uid) throw new Error('Silakan login terlebih dahulu.');

  const safeMode = mode === 'cepat' ? 'cepat' : 'rebutan';
  const safeCount = Math.max(5, Math.min(10, Math.floor(Number(questionCount) || 5)));

  let roomId = generateDuelRoomId();
  let roomRef = doc(db, 'duelRooms', roomId);

  // Hindari tabrakan ID room
  for (let i = 0; i < 6; i += 1) {
    const snap = await getDoc(roomRef);
    if (!snap.exists()) break;
    roomId = generateDuelRoomId();
    roomRef = doc(db, 'duelRooms', roomId);
  }

  const roomDoc = {
    roomId,
    status: 'waiting',
    subject: String(subject || 'MTK').trim().toUpperCase(),
    subjectName: String(subjectName || subject || 'Matematika').trim().slice(0, 60),
    level: String(level || 'semua').trim().toLowerCase(),
    levelLabel: String(levelLabel || 'Semua Jalur').trim().slice(0, 40),
    mode: safeMode,
    questionCount: safeCount,
    host: {
      uid: String(uid),
      name: String(name || 'Host').trim().slice(0, 40),
      photoURL: String(photoURL || ''),
      isReady: true,
    },
    challenger: null,
    match: null,
    inviteDeclines: {},
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
    createdAt: serverTimestamp(),
  };

  await setDoc(roomRef, roomDoc);
  saveActiveDuelSession({ roomId, role: 'host', uid });

  return { roomId, lobby: roomDoc };
};

export const joinDuelRoomInFirestore = async ({ roomId, uid, name, photoURL = '' }) => {
  const cleanRoomId = String(roomId || '').trim().toUpperCase();
  if (!cleanRoomId || !uid) throw new Error('Kode room tidak valid.');

  const roomRef = doc(db, 'duelRooms', cleanRoomId);

  const result = await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) {
      throw new Error('Kode room tidak ditemukan atau sudah berakhir.');
    }
    const data = snap.data();
    const isHost = data.host?.uid === uid;
    const isExistingChallenger = data.challenger?.uid === uid;

    if (isHost) {
      return { role: 'host', lobby: data };
    }

    if (isExistingChallenger) {
      return { role: 'challenger', lobby: data };
    }

    if (data.challenger && data.challenger.uid !== uid) {
      throw new Error('Maaf, slot lawan di room ini sudah penuh!');
    }

    if (data.status !== 'waiting') {
      throw new Error('Pertandingan di room ini sudah dimulai atau selesai.');
    }

    const challenger = {
      uid: String(uid),
      name: String(name || 'Penantang').trim().slice(0, 40),
      photoURL: String(photoURL || ''),
      isReady: true,
    };

    tx.update(roomRef, {
      challenger,
      updatedAtMs: Date.now(),
    });

    return { role: 'challenger', lobby: { ...data, challenger } };
  });

  saveActiveDuelSession({ roomId: cleanRoomId, role: result.role, uid });
  return { roomId: cleanRoomId, ...result };
};

export const subscribeDuelRoom = (roomId, onUpdate, onMissing, onError) => {
  const cleanRoomId = String(roomId || '').trim().toUpperCase();
  if (!cleanRoomId) return () => {};
  const roomRef = doc(db, 'duelRooms', cleanRoomId);
  return onSnapshot(
    roomRef,
    (snap) => {
      if (!snap.exists()) {
        onMissing?.();
        return;
      }
      onUpdate?.(snap.data());
    },
    (err) => {
      onError?.(err);
    }
  );
};

export const deleteDuelRoomInFirestore = async (roomId) => {
  const cleanRoomId = String(roomId || '').trim().toUpperCase();
  if (!cleanRoomId) return;
  try {
    await deleteDoc(doc(db, 'duelRooms', cleanRoomId));
  } catch {
    // Abaikan jika sudah terhapus atau offline
  }
  clearActiveDuelSession(cleanRoomId);
};

export const leaveDuelRoomInFirestore = async ({ roomId, uid }) => {
  const cleanRoomId = String(roomId || '').trim().toUpperCase();
  if (!cleanRoomId || !uid) return;
  const roomRef = doc(db, 'duelRooms', cleanRoomId);

  try {
    const snap = await getDoc(roomRef);
    if (!snap.exists()) {
      clearActiveDuelSession(cleanRoomId);
      return;
    }
    const data = snap.data();
    const isHost = data.host?.uid === uid;
    const isChallenger = data.challenger?.uid === uid;

    if (isHost || data.status === 'finished') {
      await deleteDoc(roomRef);
    } else if (isChallenger) {
      if (data.status === 'playing' || data.status === 'paused') {
        await finishDuelForfeitInFirestore({ roomId: cleanRoomId, forfeitByUid: uid });
      } else {
        await updateDoc(roomRef, {
          challenger: null,
          updatedAtMs: Date.now(),
        });
      }
    }
  } catch {
    // Abaikan bila sudah terhapus
  } finally {
    clearActiveDuelSession(cleanRoomId);
  }
};

/**
 * Bersihkan room ID yang masih tersisa di localStorage jika user keluar tiba-tiba
 * dari halaman lobby/duel (misalnya menutup tab atau langsung pindah halaman).
 */
export const cleanupStaleDuelRoomIfNeeded = async (uid, currentPathname = '') => {
  const session = readActiveDuelSession();
  if (!session || !uid || session.uid !== uid) return;
  const expectedPrefix = `/contest/1v1/lobby/${session.roomId}`;
  if (String(currentPathname || '').toUpperCase().startsWith(expectedPrefix.toUpperCase())) {
    return;
  }
  await leaveDuelRoomInFirestore({ roomId: session.roomId, uid });
};

// ==================== GAMEPLAY TRANSACTIONS ====================

const sanitizeQuestionsForRoom = (questions = []) =>
  questions
    .slice(0, 10)
    .filter((q) => q && typeof q.question === 'string' && q.question.trim())
    .map((q, idx) => ({
      id: String(q.id || `dq-${idx + 1}`),
      question: String(q.question).trim(),
      options: Array.isArray(q.options) ? q.options.map((o) => String(o ?? '')) : [],
      inputType: ['numpad', 'keyboard', 'choice'].includes(q.inputType)
        ? q.inputType
        : 'keyboard',
      correctAnswer: String(q.correctAnswer ?? '').trim(),
      explanation: String(q.explanation || '').trim(),
      answerLength: Math.max(1, Number(q.answerLength) || 1),
    }));

export const startDuelMatchInFirestore = async ({ roomId, hostUid, questions }) => {
  const cleanRoomId = String(roomId || '').trim().toUpperCase();
  const cleanQuestions = sanitizeQuestionsForRoom(questions);
  if (cleanQuestions.length < 5) {
    throw new Error('Minimal 5 soal valid diperlukan untuk memulai duel.');
  }
  const roomRef = doc(db, 'duelRooms', cleanRoomId);
  const now = Date.now();

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) throw new Error('Room duel sudah tidak tersedia.');
    const data = snap.data();
    if (data.host?.uid !== hostUid) throw new Error('Hanya Host yang dapat memulai duel.');
    if (!data.challenger?.uid) throw new Error('Tunggu lawan bergabung terlebih dahulu.');

    const hostId = data.host.uid;
    const chalId = data.challenger.uid;

    const match = {
      status: 'playing',
      questions: cleanQuestions,
      totalQuestions: cleanQuestions.length,
      currentIndex: 0,
      currentQuestion: cleanQuestions[0],
      scores: { [hostId]: 0, [chalId]: 0 },
      correctCounts: { [hostId]: 0, [chalId]: 0 },
      wrongCounts: { [hostId]: 0, [chalId]: 0 },
      roundPhase: 'open',
      buzzedByUid: null,
      buzzedByName: null,
      buzzTimestampMs: null,
      attemptedUids: [],
      answers: {},
      answeredUids: [],
      lastReveal: null,
      roundEndsAt: data.mode === 'cepat' ? now + DUEL_RACE_ROUND_MS : null,
      remainingRoundMs: null,
      pausedByUid: null,
      pausedByName: null,
      pauseReason: null,
      pauseDeadlineAt: null,
      winnerUid: null,
      forfeitByUid: null,
      isDraw: false,
      startedAtMs: now,
    };

    tx.update(roomRef, {
      status: 'playing',
      match,
      updatedAtMs: now,
    });
  });
};

/**
 * Kunci tombol REBUT SOAL secara atomik di Firestore (penulis pertama menang).
 */
export const buzzDuelInFirestore = async ({ roomId, uid, name, questionIndex }) => {
  const cleanRoomId = String(roomId || '').trim().toUpperCase();
  const roomRef = doc(db, 'duelRooms', cleanRoomId);
  const now = Date.now();

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) return { won: false };
    const data = snap.data();
    const m = data.match;
    if (!m || data.mode !== 'rebutan' || m.status !== 'playing' || m.roundPhase !== 'open') {
      return { won: false, winnerUid: m?.buzzedByUid || null };
    }
    if (Number(questionIndex) !== Number(m.currentIndex)) {
      return { won: false };
    }
    if (Array.isArray(m.attemptedUids) && m.attemptedUids.includes(uid)) {
      return { won: false };
    }

    const updatedMatch = {
      ...m,
      roundPhase: 'buzzed',
      buzzedByUid: uid,
      buzzedByName: String(name || 'Pemain').slice(0, 40),
      buzzTimestampMs: now,
      roundEndsAt: now + DUEL_BUZZ_ANSWER_MS,
    };

    tx.update(roomRef, {
      match: updatedMatch,
      updatedAtMs: now,
    });

    return { won: true, winnerUid: uid };
  });
};

const computeRoundReveal = (currentQ, answers, reasonText) => {
  const displayCorrect =
    currentQ.inputType === 'choice'
      ? currentQ.options?.[Number(currentQ.correctAnswer)] || currentQ.correctAnswer
      : currentQ.correctAnswer;

  return {
    correctAnswer: displayCorrect,
    explanation: currentQ.explanation || '',
    answers: { ...(answers || {}) },
    reason: reasonText,
  };
};

export const submitDuelAnswerInFirestore = async ({ roomId, uid, questionIndex, answerText }) => {
  const cleanRoomId = String(roomId || '').trim().toUpperCase();
  const roomRef = doc(db, 'duelRooms', cleanRoomId);
  const submitted = String(answerText ?? '').trim();
  if (!submitted) return { updated: false };

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) return { updated: false };
    const data = snap.data();
    const m = data.match;
    if (!m || m.status !== 'playing') return { updated: false };
    if (Number(questionIndex) !== Number(m.currentIndex)) return { updated: false };

    const players = [data.host, data.challenger].filter(Boolean);
    const player = players.find((p) => p.uid === uid);
    const opponent = players.find((p) => p.uid !== uid);
    if (!player || !opponent) return { updated: false };

    const currentQ = m.questions?.[m.currentIndex];
    if (!currentQ) return { updated: false };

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
    const now = Date.now();

    if (data.mode === 'rebutan') {
      if (m.roundPhase !== 'buzzed' || m.buzzedByUid !== uid) return { updated: false };

      if (isCorrect) {
        scores[uid] = Number(scores[uid] || 0) + DUEL_POINTS_CORRECT;
        correctCounts[uid] = Number(correctCounts[uid] || 0) + 1;
        answers[uid] = { answer: displayAnswer, isCorrect: true, delta: DUEL_POINTS_CORRECT };

        tx.update(roomRef, {
          match: {
            ...m,
            scores,
            correctCounts,
            answers,
            answeredUids: Object.keys(answers),
            roundPhase: 'reveal',
            roundEndsAt: null,
            lastReveal: computeRoundReveal(
              currentQ,
              answers,
              `${player.name} menjawab benar! (+${DUEL_POINTS_CORRECT})`
            ),
            revealAtMs: now,
          },
          updatedAtMs: now,
        });
        return { updated: true, reveal: true };
      }

      scores[uid] = Number(scores[uid] || 0) - DUEL_POINTS_WRONG;
      wrongCounts[uid] = Number(wrongCounts[uid] || 0) + 1;
      answers[uid] = { answer: displayAnswer, isCorrect: false, delta: -DUEL_POINTS_WRONG };
      if (!attemptedUids.includes(uid)) attemptedUids.push(uid);

      if (!attemptedUids.includes(opponent.uid)) {
        tx.update(roomRef, {
          match: {
            ...m,
            scores,
            wrongCounts,
            answers,
            answeredUids: Object.keys(answers),
            attemptedUids,
            buzzedByUid: opponent.uid,
            buzzedByName: opponent.name || 'Lawan',
            roundEndsAt: now + DUEL_BUZZ_ANSWER_MS,
          },
          updatedAtMs: now,
        });
        return { updated: true, reboundToUid: opponent.uid };
      }

      tx.update(roomRef, {
        match: {
          ...m,
          scores,
          wrongCounts,
          answers,
          answeredUids: Object.keys(answers),
          attemptedUids,
          roundPhase: 'reveal',
          roundEndsAt: null,
          lastReveal: computeRoundReveal(currentQ, answers, 'Kedua pemain belum tepat.'),
          revealAtMs: now,
        },
        updatedAtMs: now,
      });
      return { updated: true, reveal: true };
    }

    // Mode Cepat-Cepatan
    if (m.roundPhase !== 'open' || answers[uid]) return { updated: false };
    const delta = isCorrect ? DUEL_POINTS_CORRECT : -DUEL_POINTS_WRONG;
    scores[uid] = Number(scores[uid] || 0) + delta;
    if (isCorrect) correctCounts[uid] = Number(correctCounts[uid] || 0) + 1;
    else wrongCounts[uid] = Number(wrongCounts[uid] || 0) + 1;
    answers[uid] = { answer: displayAnswer, isCorrect, delta };

    const answeredUids = Object.keys(answers);
    const allAnswered = answeredUids.length >= 2;

    tx.update(roomRef, {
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
              lastReveal: computeRoundReveal(currentQ, answers, 'Kedua pemain sudah menjawab!'),
              revealAtMs: now,
            }
          : {}),
      },
      updatedAtMs: now,
    });

    return { updated: true, reveal: allAnswered };
  });
};

export const advanceDuelRoundInFirestore = async ({ roomId, expectedIndex }) => {
  const cleanRoomId = String(roomId || '').trim().toUpperCase();
  const roomRef = doc(db, 'duelRooms', cleanRoomId);
  const now = Date.now();

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) return;
    const data = snap.data();
    const m = data.match;
    if (!m || m.status !== 'playing' || m.roundPhase !== 'reveal') return;
    if (Number(m.currentIndex) !== Number(expectedIndex)) return;

    const nextIdx = Number(m.currentIndex) + 1;
    if (nextIdx >= m.questions.length) {
      const hostUid = data.host?.uid;
      const chalUid = data.challenger?.uid;
      const hostScore = Number(m.scores?.[hostUid] || 0);
      const chalScore = Number(m.scores?.[chalUid] || 0);
      let winnerUid = null;
      let isDraw = false;
      if (hostScore > chalScore) winnerUid = hostUid;
      else if (chalScore > hostScore) winnerUid = chalUid;
      else isDraw = true;

      tx.update(roomRef, {
        status: 'finished',
        match: {
          ...m,
          status: 'finished',
          roundPhase: 'finished',
          winnerUid,
          isDraw,
          forfeitByUid: null,
          roundEndsAt: null,
          pauseDeadlineAt: null,
          pausedByUid: null,
          pausedByName: null,
          pauseReason: null,
          finishedAtMs: now,
        },
        updatedAtMs: now,
      });
      return;
    }

    tx.update(roomRef, {
      match: {
        ...m,
        currentIndex: nextIdx,
        currentQuestion: m.questions[nextIdx],
        roundPhase: 'open',
        buzzedByUid: null,
        buzzedByName: null,
        buzzTimestampMs: null,
        attemptedUids: [],
        answers: {},
        answeredUids: [],
        lastReveal: null,
        roundEndsAt: data.mode === 'cepat' ? now + DUEL_RACE_ROUND_MS : null,
      },
      updatedAtMs: now,
    });
  });
};

export const timeoutDuelRoundInFirestore = async ({ roomId, expectedIndex }) => {
  const cleanRoomId = String(roomId || '').trim().toUpperCase();
  const roomRef = doc(db, 'duelRooms', cleanRoomId);
  const now = Date.now();

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) return;
    const data = snap.data();
    const m = data.match;
    if (!m || m.status !== 'playing' || !m.roundEndsAt || now < m.roundEndsAt) return;
    if (Number(m.currentIndex) !== Number(expectedIndex)) return;

    const currentQ = m.questions?.[m.currentIndex];
    if (!currentQ) return;

    if (data.mode === 'cepat' && m.roundPhase === 'open') {
      tx.update(roomRef, {
        match: {
          ...m,
          roundPhase: 'reveal',
          roundEndsAt: null,
          lastReveal: computeRoundReveal(currentQ, m.answers, 'Waktu habis!'),
          revealAtMs: now,
        },
        updatedAtMs: now,
      });
    } else if (data.mode === 'rebutan' && m.roundPhase === 'buzzed') {
      const timedOutUid = m.buzzedByUid;
      const players = [data.host, data.challenger].filter(Boolean);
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
        tx.update(roomRef, {
          match: {
            ...m,
            scores,
            wrongCounts,
            answers,
            answeredUids: Object.keys(answers),
            attemptedUids,
            buzzedByUid: other.uid,
            buzzedByName: other.name || 'Lawan',
            roundEndsAt: now + DUEL_BUZZ_ANSWER_MS,
          },
          updatedAtMs: now,
        });
      } else {
        tx.update(roomRef, {
          match: {
            ...m,
            scores,
            wrongCounts,
            answers,
            answeredUids: Object.keys(answers),
            attemptedUids,
            roundPhase: 'reveal',
            roundEndsAt: null,
            lastReveal: computeRoundReveal(currentQ, answers, 'Waktu menjawab habis!'),
            revealAtMs: now,
          },
          updatedAtMs: now,
        });
      }
    }
  });
};

export const setDuelPauseInFirestore = async ({
  roomId,
  paused,
  pausedByUid = null,
  pausedByName = null,
  pauseReason = 'afk',
}) => {
  const cleanRoomId = String(roomId || '').trim().toUpperCase();
  const roomRef = doc(db, 'duelRooms', cleanRoomId);
  const now = Date.now();

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) return;
    const data = snap.data();
    const m = data.match;
    if (!m || m.status === 'finished') return;

    if (paused && m.status === 'playing') {
      const remainingRoundMs = m.roundEndsAt ? Math.max(2000, m.roundEndsAt - now) : null;
      tx.update(roomRef, {
        status: 'paused',
        match: {
          ...m,
          status: 'paused',
          remainingRoundMs,
          roundEndsAt: null,
          pausedByUid,
          pausedByName: pausedByName || 'Pemain',
          pauseReason,
          pauseDeadlineAt: now + DUEL_PAUSE_GRACE_MS,
        },
        updatedAtMs: now,
      });
    } else if (!paused && m.status === 'paused') {
      tx.update(roomRef, {
        status: 'playing',
        match: {
          ...m,
          status: 'playing',
          roundEndsAt: m.remainingRoundMs ? now + m.remainingRoundMs : null,
          remainingRoundMs: null,
          pausedByUid: null,
          pausedByName: null,
          pauseReason: null,
          pauseDeadlineAt: null,
        },
        updatedAtMs: now,
      });
    }
  });
};

export const finishDuelForfeitInFirestore = async ({ roomId, forfeitByUid }) => {
  const cleanRoomId = String(roomId || '').trim().toUpperCase();
  const roomRef = doc(db, 'duelRooms', cleanRoomId);
  const now = Date.now();

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) return;
    const data = snap.data();
    const m = data.match;
    if (!m || m.status === 'finished') return;

    const hostUid = data.host?.uid;
    const chalUid = data.challenger?.uid;
    const winnerUid = forfeitByUid === hostUid ? chalUid : hostUid;

    tx.update(roomRef, {
      status: 'finished',
      match: {
        ...m,
        status: 'finished',
        roundPhase: 'finished',
        winnerUid: winnerUid || null,
        forfeitByUid: forfeitByUid || null,
        isDraw: false,
        pausedByUid: null,
        pausedByName: null,
        pauseReason: null,
        pauseDeadlineAt: null,
        roundEndsAt: null,
        finishedAtMs: now,
      },
      updatedAtMs: now,
    });
  });
};

// ==================== FIRESTORE INVITES (REAL-TIME BACKUP FOR SOCKET) ====================

export const sendDuelInviteInFirestore = async ({
  roomId,
  senderUid,
  senderName,
  senderPhoto = '',
  recipientUid,
  subject,
  subjectName,
  levelLabel,
  mode,
  questionCount,
}) => {
  const cleanRoomId = String(roomId || '').trim().toUpperCase();
  if (!cleanRoomId || !senderUid || !recipientUid || senderUid === recipientUid) return;
  const inviteRef = doc(db, 'duelInvites', recipientUid, 'items', cleanRoomId);
  await setDoc(inviteRef, {
    roomId: cleanRoomId,
    senderUid,
    senderName: String(senderName || 'Teman').slice(0, 40),
    senderPhoto: String(senderPhoto || ''),
    subject: String(subject || 'MTK').toUpperCase(),
    subjectName: String(subjectName || 'Quiz').slice(0, 60),
    levelLabel: String(levelLabel || 'Semua Jalur').slice(0, 40),
    mode: mode === 'cepat' ? 'cepat' : 'rebutan',
    questionCount: Math.max(5, Math.min(10, Number(questionCount) || 5)),
    createdAtMs: Date.now(),
  });
};

export const clearDuelInviteInFirestore = async (recipientUid, roomId) => {
  const cleanRoomId = String(roomId || '').trim().toUpperCase();
  if (!recipientUid || !cleanRoomId) return;
  try {
    await deleteDoc(doc(db, 'duelInvites', recipientUid, 'items', cleanRoomId));
  } catch {
    // Abaikan
  }
};

export const subscribeDuelInvites = (recipientUid, onInvites) => {
  if (!recipientUid) return () => {};
  return onSnapshot(
    collection(db, 'duelInvites', recipientUid, 'items'),
    (snap) => {
      const now = Date.now();
      const fresh = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((inv) => inv.roomId && (!inv.createdAtMs || now - inv.createdAtMs < 5 * 60 * 1000))
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onInvites?.(fresh);
    },
    () => {}
  );
};

export const recordDuelInviteDeclineInFirestore = async ({
  roomId,
  declinerUid,
  declinerName,
  reason,
}) => {
  const cleanRoomId = String(roomId || '').trim().toUpperCase();
  if (!cleanRoomId || !declinerUid) return;
  try {
    await updateDoc(doc(db, 'duelRooms', cleanRoomId), {
      [`inviteDeclines.${declinerUid}`]: {
        name: String(declinerName || 'Teman').slice(0, 40),
        reason: String(reason || 'Lain kali ya').slice(0, 60),
        declinedAtMs: Date.now(),
      },
      updatedAtMs: Date.now(),
    });
  } catch {
    // Abaikan bila room sudah dihapus
  }
};
