// client/src/components/ui/MateriLatihanPage.jsx
// Halaman latihan soal interaktif di sisi user (dibuka setelah membaca materi sampai bawah).
// Mendukung HTML (<br>), rumus KaTeX, media bab ({nama_media}), indikator benar/salah,
// pembahasan otomatis, streak, serta ringkasan skor akhir dengan tinjauan soal.

import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  FaArrowLeft,
  FaChevronLeft,
  FaChevronRight,
  FaCircleCheck,
  FaCircleXmark,
  FaLightbulb,
  FaTrophy,
  FaFire,
  FaRotateRight,
  FaBookOpen,
  FaClipboardList,
  FaFlagCheckered,
  FaBullseye,
  FaShareNodes,
  FaStar,
} from 'react-icons/fa6';
import { useAuth } from '../../contexts/AuthContext';
import RichMathContent from './RichMathContent';
import CelebrationBurst from './CelebrationBurst';
import ShareResultModal from './ShareResultModal';
import styles from './MateriLatihanPage.module.css';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// Hilangkan awalan huruf ganda seperti "A. " atau "B) " bila sudah cocok dengan index badge
const stripDuplicateLetterPrefix = (rawOpt, optIdx) => {
  const text = String(rawOpt ?? '').trim();
  const letter = LETTERS[optIdx];
  if (!letter) return text;
  const regex = new RegExp(`^${letter}[.)]\\s+`, 'i');
  return text.replace(regex, '');
};

// Dukung skema Firestore baru (answer = integer 0-based index) maupun string lama
const getCorrectOptionIndex = (question) => {
  const options = Array.isArray(question?.options) ? question.options : [];
  if (options.length === 0) return -1;

  if (typeof question?.answer === 'number' && Number.isInteger(question.answer)) {
    return question.answer >= 0 && question.answer < options.length ? question.answer : -1;
  }

  const parsedNum = Number(question?.answer);
  if (
    question?.answer !== '' &&
    question?.answer !== null &&
    question?.answer !== undefined &&
    Number.isInteger(parsedNum) &&
    parsedNum >= 0 &&
    parsedNum < options.length
  ) {
    return parsedNum;
  }

  return options.findIndex(
    (opt) => String(opt ?? '').trim() === String(question?.answer ?? '').trim()
  );
};

const MateriLatihanPage = ({
  mapelId,
  bab,
  materi,
  mediaList = [],
  nextMateri = null,
  onBackToMateri,
  onSelectNextMateri,
  onFinishChange,
}) => {
  const { currentUser } = useAuth();
  const questions = useMemo(() => {
    const raw = Array.isArray(materi?.latihanSoal) ? materi.latihanSoal : [];
    return raw.filter((q) => q && typeof q === 'object' && String(q.question || '').trim());
  }, [materi?.latihanSoal]);

  const [currentIdx, setCurrentIdx] = useState(0);
  // key = index soal (0..n-1) -> index opsi yang dipilih user
  const [answers, setAnswers] = useState({});
  const [showSummary, setShowSummary] = useState(false);
  const [burstCount, setBurstCount] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);
  const scrollBodyRef = useRef(null);

  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [currentIdx, showSummary, materi?.id]);

  // Reset bila user berpindah materi
  useEffect(() => {
    setCurrentIdx(0);
    setAnswers({});
    setShowSummary(false);
    setShareOpen(false);
  }, [materi?.id]);

  // Beri tahu halaman induk apakah user sudah selesai latihan (atau tidak ada soal)
  useEffect(() => {
    if (typeof onFinishChange === 'function') {
      onFinishChange(showSummary || questions.length === 0);
    }
  }, [showSummary, questions.length, onFinishChange]);

  const stats = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    let currentStreak = 0;
    let bestStreak = 0;
    let activeStreak = 0;

    questions.forEach((q, idx) => {
      const picked = answers[idx];
      if (picked === undefined) {
        activeStreak = 0;
        return;
      }
      const correctIdx = getCorrectOptionIndex(q);
      if (picked === correctIdx) {
        correct += 1;
        activeStreak += 1;
        if (activeStreak > bestStreak) bestStreak = activeStreak;
      } else {
        wrong += 1;
        activeStreak = 0;
      }
    });

    // Hitung streak aktif berurutan mundur dari soal yang baru dijawab
    for (let i = questions.length - 1; i >= 0; i -= 1) {
      const picked = answers[i];
      if (picked === undefined) continue;
      if (picked === getCorrectOptionIndex(questions[i])) {
        currentStreak += 1;
      } else {
        break;
      }
    }

    const total = questions.length;
    const answered = correct + wrong;
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;

    return { total, answered, correct, wrong, pct, currentStreak, bestStreak };
  }, [questions, answers]);

  const resultHeadline =
    stats.pct >= 90
      ? 'Luar Biasa! Nilai Sempurna!'
      : stats.pct >= 75
        ? 'Kerja Bagus! Pemahaman Mantap'
        : stats.pct >= 50
          ? 'Cukup Baik, Terus Berlatih!'
          : 'Jangan Menyerah, Yuk Coba Lagi!';

  const shareSubtitle = `${mapelId || ''} · ${bab?.id ? bab.id.toUpperCase() : `BAB ${bab?.nomor || 1}`}`;
  const shareUsername =
    currentUser?.username || currentUser?.name || currentUser?.displayName || 'pelajar';

  const sharePayload = useMemo(
    () => ({
      type: 'materi',
      title: materi?.judul || 'Materi Belajar',
      subtitle: shareSubtitle,
      percent: stats.pct,
      correct: stats.correct,
      wrong: stats.wrong,
      total: stats.total,
      extraLabel: 'Streak',
      extraValue: stats.bestStreak,
      username: shareUsername,
      headline: resultHeadline,
    }),
    [
      materi?.judul,
      shareSubtitle,
      stats.pct,
      stats.correct,
      stats.wrong,
      stats.total,
      stats.bestStreak,
      shareUsername,
      resultHeadline,
    ]
  );

  if (questions.length === 0) {
    return (
      <div className={styles.shell}>
        <header className={styles.topBar}>
          <button type="button" className={styles.backBtn} onClick={() => onBackToMateri(true)}>
            <FaArrowLeft aria-hidden="true" />
            <span>Kembali</span>
          </button>
          <div className={styles.topCenter}>
            <span className={styles.topTitle}>Latihan Soal</span>
          </div>
          <div style={{ width: 72 }} aria-hidden="true" />
        </header>
        <div className={styles.scrollBody}>
          <div className={styles.emptyCard}>
            <FaClipboardList style={{ fontSize: '2rem', color: 'var(--primary-color)' }} aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Belum Ada Latihan Soal</h2>
            <p style={{ margin: 0, color: 'var(--text-color-muted)', fontSize: '0.9rem' }}>
              Latihan soal untuk materi ini belum ditambahkan.
            </p>
            <button type="button" className={styles.primaryActionBtn} onClick={() => onBackToMateri(true)}>
              <FaBookOpen aria-hidden="true" />
              <span>Kembali ke Materi</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentQuestion = questions[currentIdx] || questions[0];
  const currentOptions = Array.isArray(currentQuestion.options) ? currentQuestion.options : [];
  const correctOptIdx = getCorrectOptionIndex(currentQuestion);
  const pickedOptIdx = answers[currentIdx];
  const isAnswered = pickedOptIdx !== undefined;
  const isCurrentCorrect = isAnswered && pickedOptIdx === correctOptIdx;
  const progressPct = stats.total > 0 ? Math.round((stats.answered / stats.total) * 100) : 0;

  const handlePickOption = (optIdx) => {
    if (isAnswered) return;
    setAnswers((prev) => ({ ...prev, [currentIdx]: optIdx }));
  };

  const handleNextOrFinish = () => {
    if (currentIdx < stats.total - 1) {
      setCurrentIdx((prev) => prev + 1);
      return;
    }

    const firstUnanswered = questions.findIndex((_, idx) => answers[idx] === undefined);
    if (firstUnanswered !== -1) {
      setCurrentIdx(firstUnanswered);
      return;
    }

    setShowSummary(true);
    setBurstCount((prev) => prev + 1);
  };

  const handleRestart = () => {
    setAnswers({});
    setCurrentIdx(0);
    setShowSummary(false);
    setShareOpen(false);
  };

  const ringRadius = 58;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - stats.pct / 100);
  const ringColor =
    stats.pct >= 80 ? '#16a34a' : stats.pct >= 60 ? 'var(--primary-color)' : '#f59e0b';

  const tierKey = stats.pct >= 80 ? 'gold' : stats.pct >= 60 ? 'blue' : 'amber';
  const tierLabel =
    stats.pct >= 80
      ? 'MATERI DIPAHAMI'
      : stats.pct >= 60
        ? 'PROGRES BAGUS'
        : 'TERUS BERLATIH';

  return (
    <div className={styles.shell}>
      {/* Sticky Top Header */}
      <header className={styles.topBar}>
        <button
          type="button"
          className={styles.backBtn}
          onClick={() => onBackToMateri(showSummary)}
        >
          <FaArrowLeft aria-hidden="true" />
          <span>Materi</span>
        </button>

        <div className={styles.topCenter}>
          <span className={styles.topTitle}>Latihan Soal</span>
          <span className={styles.topSub}>
            {mapelId} · {bab?.id ? bab.id.toUpperCase() : `BAB ${bab?.nomor || 1}`} — {materi?.judul}
          </span>
        </div>

        <div className={styles.scoreChip} aria-label={`Skor benar ${stats.correct} dari ${stats.total}`}>
          <FaCircleCheck aria-hidden="true" />
          <span>
            {stats.correct}/{stats.total}
          </span>
        </div>
      </header>

      {/* Progress Track */}
      <div className={styles.progressTrack} role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
        <div className={styles.progressFill} style={{ width: `${showSummary ? 100 : progressPct}%` }} />
      </div>

      {/* Main Scroll Area */}
      <div className={styles.scrollBody} ref={scrollBodyRef}>
        <div className={styles.container}>
          {showSummary ? (
            <>
              <section
                className={`${styles.resultCard} ${styles[`tier_${tierKey}`]}`}
                aria-label="Ringkasan hasil latihan"
              >
                <div className={styles.resultGlow} aria-hidden="true" />
                <span className={styles.tierBadge}>
                  {stats.pct >= 80 ? (
                    <FaTrophy aria-hidden="true" />
                  ) : stats.pct >= 60 ? (
                    <FaStar aria-hidden="true" />
                  ) : (
                    <FaFire aria-hidden="true" />
                  )}
                  <span>{tierLabel}</span>
                </span>

                <div className={styles.ringWrap}>
                  <svg className={styles.ringSvg} viewBox="0 0 140 140" aria-hidden="true">
                    <circle className={styles.ringTrack} cx="70" cy="70" r={ringRadius} />
                    <circle
                      className={styles.ringProgress}
                      cx="70"
                      cy="70"
                      r={ringRadius}
                      stroke={ringColor}
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                  <div className={styles.ringCenter}>
                    <span className={styles.ringValue}>{stats.pct}%</span>
                    <span className={styles.ringCaption}>Akurasi</span>
                  </div>
                </div>

                <h1 className={styles.resultHeadline}>{resultHeadline}</h1>
                <p className={styles.resultSubtext}>
                  Kamu menyelesaikan {stats.total} soal latihan pada materi <strong>{materi?.judul}</strong>. Cek kembali pembahasan di bawah untuk memperkuat pemahamanmu.
                </p>

                <div className={styles.statsGrid}>
                  <div className={`${styles.statTile} ${styles.statTileCorrect}`}>
                    <FaCircleCheck className={styles.statIcon} style={{ color: 'var(--success-color)' }} aria-hidden="true" />
                    <span className={styles.statValue}>{stats.correct}</span>
                    <span className={styles.statLabel}>Benar</span>
                  </div>
                  <div className={`${styles.statTile} ${styles.statTileWrong}`}>
                    <FaCircleXmark className={styles.statIcon} style={{ color: 'var(--danger-color)' }} aria-hidden="true" />
                    <span className={styles.statValue}>{stats.wrong}</span>
                    <span className={styles.statLabel}>Salah</span>
                  </div>
                  <div className={styles.statTile}>
                    <FaBullseye className={styles.statIcon} style={{ color: 'var(--primary-color)' }} aria-hidden="true" />
                    <span className={styles.statValue}>{stats.pct}%</span>
                    <span className={styles.statLabel}>Skor</span>
                  </div>
                  <div className={styles.statTile}>
                    <FaFire className={styles.statIcon} style={{ color: 'var(--warning-color)' }} aria-hidden="true" />
                    <span className={styles.statValue}>{stats.bestStreak}</span>
                    <span className={styles.statLabel}>Streak Terbaik</span>
                  </div>
                </div>

                <button
                  type="button"
                  className={styles.shareHeroBtn}
                  onClick={() => setShareOpen(true)}
                >
                  <FaShareNodes aria-hidden="true" />
                  <span>Bagikan Hasil</span>
                </button>

                <div className={styles.resultActions}>
                  <button type="button" className={styles.navBtn} onClick={handleRestart}>
                    <FaRotateRight aria-hidden="true" />
                    <span>Ulangi Latihan</span>
                  </button>
                  <button
                    type="button"
                    className={styles.navBtn}
                    onClick={() => onBackToMateri(true)}
                  >
                    <FaBookOpen aria-hidden="true" />
                    <span>Kembali ke Materi</span>
                  </button>
                  {nextMateri && onSelectNextMateri && (
                    <button
                      type="button"
                      className={`${styles.primaryActionBtn} ${styles.finishActionBtn}`}
                      onClick={() => onSelectNextMateri(nextMateri)}
                    >
                      <span>Materi Berikutnya</span>
                      <FaChevronRight aria-hidden="true" />
                    </button>
                  )}
                </div>
              </section>

              <section className={styles.reviewSection} aria-label="Tinjauan pembahasan soal">
                <h2 className={styles.reviewTitle}>
                  <FaTrophy style={{ color: 'var(--warning-color)' }} aria-hidden="true" />
                  <span>Tinjauan &amp; Pembahasan ({stats.total} Soal)</span>
                </h2>

                {questions.map((q, idx) => {
                  const userAns = answers[idx];
                  const rightAns = getCorrectOptionIndex(q);
                  const isOk = userAns === rightAns;
                  const opts = Array.isArray(q.options) ? q.options : [];
                  return (
                    <article key={`${q.id || idx}-${idx}`} className={styles.reviewItem}>
                      <div className={styles.reviewItemHeader}>
                        <span className={styles.reviewIndex}>Soal {idx + 1}</span>
                        {isOk ? (
                          <span className={styles.reviewBadgeOk}>
                            <FaCircleCheck aria-hidden="true" />
                            <span>Benar</span>
                          </span>
                        ) : (
                          <span className={styles.reviewBadgeBad}>
                            <FaCircleXmark aria-hidden="true" />
                            <span>Salah</span>
                          </span>
                        )}
                      </div>

                      <div className={styles.reviewQuestion}>
                        <RichMathContent content={q.question} mediaList={mediaList} />
                      </div>

                      <div className={styles.reviewAnswerRows}>
                        {!isOk && userAns !== undefined && (
                          <div className={styles.reviewAnsWrong}>
                            <strong>Jawabanmu: </strong>
                            <RichMathContent
                              content={opts[userAns] ?? '-'}
                              mediaList={mediaList}
                              inline
                            />
                          </div>
                        )}
                        <div className={styles.reviewAnsCorrect}>
                          <strong>Jawaban benar: </strong>
                          <RichMathContent
                            content={rightAns >= 0 ? opts[rightAns] : '-'}
                            mediaList={mediaList}
                            inline
                          />
                        </div>
                      </div>

                      {q.explanation && (
                        <div className={styles.reviewExplain}>
                          <strong style={{ color: 'var(--primary-color)' }}>Penjelasan: </strong>
                          <RichMathContent content={q.explanation} mediaList={mediaList} />
                        </div>
                      )}
                    </article>
                  );
                })}
              </section>
            </>
          ) : (
            <>
              {/* Step Counter & Jump Buttons */}
              <div className={styles.stepRow}>
                <span className={styles.stepCounter}>
                  Soal <strong>{currentIdx + 1}</strong> dari {stats.total} · {stats.answered} terjawab
                </span>

                <div className={styles.stepDots} role="group" aria-label="Navigasi nomor soal">
                  {questions.map((q, idx) => {
                    const ans = answers[idx];
                    const isDotAnswered = ans !== undefined;
                    const isDotCorrect = isDotAnswered && ans === getCorrectOptionIndex(q);
                    const dotClasses = [styles.stepDot];
                    if (idx === currentIdx) dotClasses.push(styles.stepDotCurrent);
                    if (isDotAnswered) {
                      dotClasses.push(isDotCorrect ? styles.stepDotCorrect : styles.stepDotWrong);
                    }
                    return (
                      <button
                        key={`${q.id || idx}-${idx}`}
                        type="button"
                        className={dotClasses.join(' ')}
                        onClick={() => setCurrentIdx(idx)}
                        aria-label={`Buka soal ${idx + 1}`}
                        aria-current={idx === currentIdx ? 'step' : undefined}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Question Card */}
              <article className={styles.questionCard} key={`${materi?.id}-${currentIdx}`}>
                <div className={styles.cardTopMeta}>
                  <span className={styles.questionBadge}>
                    <FaClipboardList aria-hidden="true" />
                    <span>SOAL {String(currentIdx + 1).padStart(2, '0')}</span>
                  </span>

                  {stats.currentStreak >= 2 && (
                    <span className={styles.streakBadge}>
                      <FaFire aria-hidden="true" />
                      <span>Streak ×{stats.currentStreak}</span>
                    </span>
                  )}
                </div>

                <div className={styles.questionBody}>
                  <RichMathContent content={currentQuestion.question} mediaList={mediaList} />
                </div>

                <div className={styles.optionsList} role="group" aria-label="Pilihan jawaban">
                  {currentOptions.map((opt, optIdx) => {
                    const isPicked = pickedOptIdx === optIdx;
                    const isRight = optIdx === correctOptIdx;
                    const letter = LETTERS[optIdx] || String(optIdx + 1);
                    const displayText = stripDuplicateLetterPrefix(opt, optIdx);

                    const btnClasses = [styles.optionBtn];
                    if (isAnswered) {
                      if (isRight) {
                        btnClasses.push(styles.optionCorrect);
                      } else if (isPicked) {
                        btnClasses.push(styles.optionWrong);
                      } else {
                        btnClasses.push(styles.optionMuted);
                      }
                    }

                    return (
                      <button
                        key={optIdx}
                        type="button"
                        className={btnClasses.join(' ')}
                        disabled={isAnswered}
                        onClick={() => handlePickOption(optIdx)}
                      >
                        <span className={styles.optionLetter}>{letter}</span>
                        <span className={styles.optionContent}>
                          <RichMathContent content={displayText} mediaList={mediaList} inline />
                        </span>
                        {isAnswered && isRight && (
                          <span className={styles.optionStatus}>
                            <span className={styles.optionStatusText}>
                              {isPicked ? 'Benar' : 'Jawaban Benar'}
                            </span>
                            <FaCircleCheck className={styles.optionStatusIcon} aria-hidden="true" />
                          </span>
                        )}
                        {isAnswered && isPicked && !isRight && (
                          <span className={styles.optionStatus}>
                            <span className={styles.optionStatusText}>Kurang Tepat</span>
                            <FaCircleXmark className={styles.optionStatusIcon} aria-hidden="true" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Penjelasan Muncul Otomatis Setelah Menjawab */}
                {isAnswered && (
                  <div
                    className={`${styles.explanationCard} ${
                      isCurrentCorrect ? styles.explanationCorrect : styles.explanationWrong
                    }`}
                    role="status"
                    aria-live="polite"
                  >
                    <div className={styles.explanationHeader}>
                      {isCurrentCorrect ? (
                        <>
                          <FaCircleCheck className={styles.explanationIcon} aria-hidden="true" />
                          <span>Mantap! Jawabanmu Benar</span>
                        </>
                      ) : (
                        <>
                          <FaCircleXmark className={styles.explanationIcon} aria-hidden="true" />
                          <span>Jawabanmu Belum Tepat</span>
                        </>
                      )}
                    </div>

                    {!isCurrentCorrect && correctOptIdx >= 0 && (
                      <div className={styles.explanationCorrectLabel}>
                        <span>Jawaban yang benar adalah:</span>
                        <strong>
                          <RichMathContent
                            content={currentOptions[correctOptIdx]}
                            mediaList={mediaList}
                            inline
                          />
                        </strong>
                      </div>
                    )}

                    {currentQuestion.explanation && (
                      <div className={styles.explanationBodyWrap}>
                        <div className={styles.explanationSubTitle}>
                          <FaLightbulb aria-hidden="true" />
                          <span>Penjelasan</span>
                        </div>
                        <div className={styles.explanationText}>
                          <RichMathContent
                            content={currentQuestion.explanation}
                            mediaList={mediaList}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </article>

              {/* Bottom Navigation */}
              <div className={styles.actionBar}>
                <button
                  type="button"
                  className={styles.navBtn}
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((prev) => Math.max(0, prev - 1))}
                >
                  <FaChevronLeft aria-hidden="true" />
                  <span>Sebelumnya</span>
                </button>

                <button
                  type="button"
                  className={`${styles.primaryActionBtn} ${
                    currentIdx === stats.total - 1 && stats.answered === stats.total
                      ? styles.finishActionBtn
                      : ''
                  }`}
                  disabled={!isAnswered}
                  onClick={handleNextOrFinish}
                >
                  {currentIdx < stats.total - 1 ? (
                    <>
                      <span>Soal Berikutnya</span>
                      <FaChevronRight aria-hidden="true" />
                    </>
                  ) : stats.answered < stats.total ? (
                    <>
                      <span>Lanjut Soal Tersisa</span>
                      <FaChevronRight aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      <FaFlagCheckered aria-hidden="true" />
                      <span>Lihat Hasil</span>
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      {showSummary && burstCount > 0 && <CelebrationBurst key={burstCount} />}

      <ShareResultModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        payload={sharePayload}
      />
    </div>
  );
};

export default MateriLatihanPage;
