// client/src/services/duelQuestionService.js
// Mengambil soal duel 1v1 langsung dari koleksi Firestore `quiz/{mapelId}/{paketId}`
// sesuai kategori jalur belajar (`paket.tingkat`) yang dipilih host.

import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { db } from '../config/firebaseConfig';
import { matchesLearningLevel, normalizeAdminLevel } from '../constants/learningLevel';
import { DEFAULT_MAPEL_LIST, getMapelLabel, isQuizActive } from './quizAdminService';

/**
 * Strip tag HTML sederhana untuk menganalisis apakah jawaban berupa angka/teks pendek.
 */
const stripSimpleText = (value) =>
  String(value ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/\$/g, '')
    .replace(/&nbsp;/gi, ' ')
    .trim();

export const isNumericAnswer = (raw) => {
  const clean = stripSimpleText(raw).replace(/,/g, '.').replace(/\s+/g, '');
  if (!clean) return false;
  return /^-?\d+(\.\d+)?(\/-?\d+(\.\d+)?)?$/.test(clean);
};

export const normalizeDuelAnswer = (raw) =>
  stripSimpleText(raw)
    .toLowerCase()
    .replace(/,/g, '.')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Tentukan tipe input custom agar keyboard bawaan HP tidak pernah muncul:
 * - 'numpad'   : jawaban berupa angka / desimal / pecahan / negatif
 * - 'keyboard' : jawaban teks pendek (huruf, maks 18 karakter)
 * - 'choice'   : fallback tombol pilihan A/B/C/D untuk soal pilihan ganda berteks panjang / HTML / LaTeX
 */
const resolveDuelQuestionShape = (rawItem, idx) => {
  const questionText = String(rawItem?.question || '').trim();
  if (!questionText) return null;

  const options = Array.isArray(rawItem?.options)
    ? rawItem.options.map((opt) => String(opt ?? '').trim()).filter(Boolean)
    : [];

  // Cek apakah soal memang memiliki field jawaban teks/angka langsung
  const explicitAnswer =
    typeof rawItem?.correctAnswer === 'string' && rawItem.correctAnswer.trim()
      ? rawItem.correctAnswer.trim()
      : typeof rawItem?.jawaban === 'string' && rawItem.jawaban.trim()
        ? rawItem.jawaban.trim()
        : '';

  const answerIdx = Number.isInteger(Number(rawItem?.answer)) ? Number(rawItem.answer) : 0;
  const fromOption = options[answerIdx] || '';
  const targetRaw = explicitAnswer || fromOption;
  const plainTarget = stripSimpleText(targetRaw);
  const hasRichMarkup = /<|>|\\|\$/.test(targetRaw);

  let inputType = 'choice';
  let correctAnswer = plainTarget;

  if (explicitAnswer) {
    inputType = isNumericAnswer(plainTarget) ? 'numpad' : 'keyboard';
    correctAnswer = plainTarget;
  } else if (plainTarget && !hasRichMarkup && isNumericAnswer(plainTarget) && plainTarget.length <= 12) {
    inputType = 'numpad';
    correctAnswer = plainTarget;
  } else if (
    plainTarget &&
    !hasRichMarkup &&
    plainTarget.length <= 16 &&
    /^[a-zA-Z0-9\s-]+$/.test(plainTarget) &&
    plainTarget.split(/\s+/).length <= 2
  ) {
    inputType = 'keyboard';
    correctAnswer = plainTarget;
  } else if (options.length >= 2) {
    inputType = 'choice';
    correctAnswer = String(answerIdx);
  } else {
    inputType = isNumericAnswer(plainTarget) ? 'numpad' : 'keyboard';
    correctAnswer = plainTarget;
  }

  return {
    id: String(rawItem?.id || `dq-${idx + 1}`),
    question: questionText,
    options: options.length >= 2 ? options : [],
    inputType,
    correctAnswer,
    explanation: String(rawItem?.explanation || '').trim(),
    answerLength: Math.max(1, plainTarget.length),
  };
};

export const shuffleArray = (arr) => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const shuffleChoiceQuestion = (q) => {
  if (!q || q.inputType !== 'choice' || !Array.isArray(q.options) || q.options.length < 2) {
    return q;
  }
  const correctIdx = Number(q.correctAnswer);
  if (!Number.isInteger(correctIdx) || correctIdx < 0 || correctIdx >= q.options.length) {
    return q;
  }
  const tagged = q.options.map((text, idx) => ({ text, isCorrect: idx === correctIdx }));
  const shuffled = shuffleArray(tagged);
  const newCorrectIdx = shuffled.findIndex((item) => item.isCorrect);
  return {
    ...q,
    options: shuffled.map((item) => item.text),
    correctAnswer: String(newCorrectIdx >= 0 ? newCorrectIdx : 0),
  };
};

export const shuffleDuelQuestions = (questions = []) =>
  shuffleArray(questions.map((q) => shuffleChoiceQuestion(q)));

/**
 * Ambil daftar mapel yang tersedia di koleksi `quiz` (digabung dengan default).
 */
export const fetchAvailableDuelSubjects = async () => {
  const map = new Map(DEFAULT_MAPEL_LIST.map((m) => [m.id, { id: m.id, name: m.nama }]));
  try {
    const snap = await getDocs(collection(db, 'quiz'));
    snap.forEach((docSnap) => {
      const data = docSnap.data() || {};
      const id = docSnap.id;
      map.set(id, { id, name: data.nama || getMapelLabel(id) });
    });
  } catch {
    // Tetap gunakan daftar default bila Firestore offline
  }
  return Array.from(map.values());
};

/**
 * Ambil soal acak untuk duel 1v1 dari `quiz/{mapelId}/{paketId}` yang sesuai kategori.
 */
export const fetchDuelQuestionsForMatch = async ({ mapelId, level, count = 5 }) => {
  const cleanMapelId = String(mapelId || '').trim().toUpperCase();
  const safeCount = Math.max(5, Math.min(10, Math.floor(Number(count) || 5)));

  const mapelRef = doc(db, 'quiz', cleanMapelId);
  const mapelSnap = await getDoc(mapelRef);
  if (!mapelSnap.exists()) {
    throw new Error(`Belum ada paket soal untuk mapel ${cleanMapelId}.`);
  }

  const data = mapelSnap.data() || {};
  const paketList = Array.isArray(data.paketList) ? data.paketList : [];

  // Filter paket berdasarkan kategori yang dipilih host ('semua' menampilkan semua paket)
  const matchingPakets = paketList.filter((paket) => {
    if (!paket || !paket.id) return false;
    if (!level || level === 'semua') return true;
    const paketLevel = normalizeAdminLevel(paket.tingkat);
    return matchesLearningLevel(paketLevel, level);
  });

  if (matchingPakets.length === 0) {
    throw new Error(`Belum ada paket soal untuk kategori ini di mapel ${cleanMapelId}.`);
  }

  const shuffledPakets = shuffleArray(matchingPakets);
  const pool = [];
  const seenQuestions = new Set();
  const allSets = await Promise.all(
    shuffledPakets.map(async (paket) => {
      try {
        const snap = await getDocs(collection(db, 'quiz', cleanMapelId, paket.id));
        const items = [];
        snap.forEach((d) => {
          const qDoc = d.data() || {};
          if (!isQuizActive(qDoc)) return;
          const soalArr = Array.isArray(qDoc.soal) ? qDoc.soal : [];
          shuffleArray(soalArr).forEach((s) => items.push(s));
        });
        return shuffleArray(items);
      } catch {
        return [];
      }
    })
  );

  shuffleArray(allSets).forEach((arr) => {
    arr.forEach((raw, idx) => {
      const shaped = resolveDuelQuestionShape(raw, pool.length + idx);
      if (!shaped) return;
      const key = normalizeDuelAnswer(shaped.question);
      if (key && seenQuestions.has(key)) return;
      if (key) seenQuestions.add(key);
      pool.push(shaped);
    });
  });

  if (pool.length < safeCount) {
    throw new Error(
      `Soal aktif tersedia hanya ${pool.length}, belum cukup untuk ${safeCount} soal. Kurangi jumlah soal atau tambah soal di Admin.`
    );
  }

  return shuffleDuelQuestions(shuffleArray(pool).slice(0, safeCount));
};
