// client/src/components/ui/QuizPlayer.jsx
// Komponen pengerjaan kuis untuk user:
// - Selama menjawab, benar/salah TIDAK ditampilkan.
// - User bebas memilih/mengubah jawaban dan berpindah soal.
// - Setelah selesai, tampilkan kartu ringkasan hasil beserta kartu review per soal dan pembahasannya.

import React, { useState, useMemo } from 'react';
import {
  FaArrowLeft,
  FaChevronLeft,
  FaChevronRight,
  FaCheck,
  FaXmark,
  FaMinus,
  FaRotateRight,
  FaShareNodes,
  FaTrophy,
  FaStar,
  FaFire,
  FaCircleCheck,
  FaCircleXmark,
} from 'react-icons/fa6';
import { useAuth } from '../../contexts/AuthContext';
import RichMathContent from './RichMathContent';
import CelebrationBurst from './CelebrationBurst';
import ShareResultModal from './ShareResultModal';
import styles from './QuizPlayer.module.css';

const QuizPlayer = ({
  quizTitle,
  paketLabel,
  questions = [],
  mediaList = [],
  onExit,
}) => {
  const { currentUser } = useAuth();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({}); // { [questionIdx]: optionIdx }
  const [submitted, setSubmitted] = useState(false);
  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [burstCount, setBurstCount] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);

  const totalQuestions = questions.length;
  const currentQuestion = questions[currentIndex] || null;
  const answeredCount = Object.keys(answers).length;
  const unansweredCount = Math.max(0, totalQuestions - answeredCount);

  const summary = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    let empty = 0;

    questions.forEach((q, idx) => {
      if (answers[idx] === undefined) {
        empty += 1;
      } else if (Number(answers[idx]) === Number(q.answer)) {
        correct += 1;
      } else {
        wrong += 1;
      }
    });

    const percent = totalQuestions > 0 ? Math.round((correct / totalQuestions) * 100) : 0;
    return { correct, wrong, empty, percent };
  }, [questions, answers, totalQuestions]);

  const handleSelectOption = (optionIdx) => {
    if (submitted) return;
    setAnswers((prev) => ({ ...prev, [currentIndex]: optionIdx }));
  };

  const handleRequestFinish = () => {
    if (unansweredCount > 0) {
      setConfirmFinishOpen(true);
      return;
    }
    setSubmitted(true);
    setBurstCount((prev) => prev + 1);
  };

  const handleConfirmFinish = () => {
    setConfirmFinishOpen(false);
    setSubmitted(true);
    setBurstCount((prev) => prev + 1);
  };

  const handleRequestExit = () => {
    if (!submitted) {
      setConfirmExitOpen(true);
      return;
    }
    onExit();
  };

  const handleRetry = () => {
    setAnswers({});
    setCurrentIndex(0);
    setSubmitted(false);
    setShareOpen(false);
  };

  const summaryHeadline =
    summary.percent >= 90
      ? 'Luar Biasa! Juara Quiz!'
      : summary.percent >= 80
        ? 'Hebat! Menang dengan Skor Tinggi!'
        : summary.percent >= 60
          ? 'Lumayan, Terus Latihan!'
          : 'Ayo Coba Lagi!';

  const tierKey =
    summary.percent >= 80 ? 'gold' : summary.percent >= 60 ? 'blue' : 'amber';

  const tierLabel =
    summary.percent >= 80
      ? 'JUARA QUIZ'
      : summary.percent >= 60
        ? 'HASIL MANTAP'
        : 'TERUS SEMANGAT';

  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - summary.percent / 100);
  const ringColor =
    summary.percent >= 80
      ? '#16a34a'
      : summary.percent >= 60
        ? 'var(--primary-color)'
        : '#f59e0b';

  const shareUsername =
    currentUser?.username || currentUser?.name || currentUser?.displayName || 'pelajar';

  const sharePayload = useMemo(
    () => ({
      type: 'quiz',
      title: quizTitle || 'QuizPride',
      subtitle: paketLabel || '',
      percent: summary.percent,
      correct: summary.correct,
      wrong: summary.wrong,
      total: totalQuestions,
      extraLabel: 'Kosong',
      extraValue: summary.empty,
      username: shareUsername,
      headline: summaryHeadline,
    }),
    [
      quizTitle,
      paketLabel,
      summary.percent,
      summary.correct,
      summary.wrong,
      summary.empty,
      totalQuestions,
      shareUsername,
      summaryHeadline,
    ]
  );

  const progressPct = totalQuestions > 0
    ? Math.round((answeredCount / totalQuestions) * 100)
    : 0;

  if (totalQuestions === 0) {
    return (
      <div className={styles.playerShell}>
        <header className={styles.playerHeader}>
          <div className={styles.headerTopRow}>
            <button
              type="button"
              className={styles.iconBackBtn}
              onClick={onExit}
              aria-label="Kembali ke daftar kuis"
            >
              <FaArrowLeft aria-hidden="true" />
            </button>
            <div className={styles.headerTitleBlock}>
              <span className={styles.headerSubtitle}>{paketLabel}</span>
              <h2 className={styles.headerTitle}>{quizTitle}</h2>
            </div>
          </div>
        </header>
        <div className={styles.playerScrollBody}>
          <div className={styles.summaryCard}>
            <h3 className={styles.summaryTitle}>Soal belum tersedia</h3>
            <p className={styles.summarySubtitle}>
              Kuis ini belum memiliki daftar soal aktif untuk dikerjakan.
            </p>
            <button type="button" className={styles.primaryActionBtn} onClick={onExit}>
              Kembali ke Daftar
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.playerShell}>
      {/* Header Sticky */}
      <header className={styles.playerHeader}>
        <div className={styles.headerTopRow}>
          <button
            type="button"
            className={styles.iconBackBtn}
            onClick={handleRequestExit}
            aria-label="Kembali ke daftar kuis"
          >
            <FaArrowLeft aria-hidden="true" />
          </button>
          <div className={styles.headerTitleBlock}>
            <span className={styles.headerSubtitle}>{paketLabel}</span>
            <h2 className={styles.headerTitle}>{quizTitle}</h2>
          </div>
          <span className={styles.counterBadge}>
            {submitted
              ? `${summary.correct}/${totalQuestions}`
              : `${currentIndex + 1}/${totalQuestions}`}
          </span>
        </div>

        {!submitted && (
          <>
            <div className={styles.progressTrack} aria-label="Progres pengerjaan">
              <div
                className={styles.progressFill}
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className={styles.navDotsRow} role="tablist" aria-label="Navigasi nomor soal">
              {questions.map((q, idx) => {
                const isActive = idx === currentIndex;
                const isAnswered = answers[idx] !== undefined;
                return (
                  <button
                    key={`${q.id || idx}-${idx}`}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`${styles.navDot} ${
                      isActive
                        ? styles.navDotActive
                        : isAnswered
                          ? styles.navDotAnswered
                          : ''
                    }`}
                    onClick={() => setCurrentIndex(idx)}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </header>

      {/* Konten Utama: Pengerjaan Soal atau Review Akhir */}
      {!submitted ? (
        <>
          <main className={styles.playerScrollBody}>
            {currentQuestion && (
              <article className={styles.questionCard}>
                <span className={styles.questionTag}>
                  Soal {currentIndex + 1} dari {totalQuestions}
                </span>

                <div className={styles.questionContent}>
                  <RichMathContent
                    content={currentQuestion.question}
                    mediaList={mediaList}
                  />
                </div>

                <div className={styles.optionsStack} role="radiogroup" aria-label="Pilihan jawaban">
                  {(Array.isArray(currentQuestion.options) ? currentQuestion.options : []).map(
                    (opt, optIdx) => {
                      const isSelected = answers[currentIndex] === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          className={`${styles.optionBtn} ${
                            isSelected ? styles.optionBtnSelected : ''
                          }`}
                          onClick={() => handleSelectOption(optIdx)}
                        >
                          <span
                            className={`${styles.optionRadio} ${
                              isSelected ? styles.optionRadioSelected : ''
                            }`}
                            aria-hidden="true"
                          >
                            {isSelected && <span className={styles.optionRadioDot} />}
                          </span>
                          <span className={styles.optionTextWrap}>
                            <RichMathContent
                              content={opt}
                              mediaList={mediaList}
                              inline
                            />
                          </span>
                        </button>
                      );
                    }
                  )}
                </div>
              </article>
            )}

            <p className={styles.neutralNote}>
              Hasil benar atau salah dan pembahasan ditampilkan setelah seluruh kuis selesai.
            </p>
          </main>

          <footer className={styles.playerFooter}>
            <button
              type="button"
              className={styles.navActionBtn}
              onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
              disabled={currentIndex === 0}
            >
              <FaChevronLeft aria-hidden="true" />
              <span>Sebelumnya</span>
            </button>

            {currentIndex < totalQuestions - 1 ? (
              <button
                type="button"
                className={styles.primaryActionBtn}
                onClick={() =>
                  setCurrentIndex((prev) => Math.min(totalQuestions - 1, prev + 1))
                }
              >
                <span>Berikutnya</span>
                <FaChevronRight aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                className={styles.finishActionBtn}
                onClick={handleRequestFinish}
              >
                <FaCheck aria-hidden="true" />
                <span>Selesai</span>
              </button>
            )}
          </footer>
        </>
      ) : (
        <main className={styles.playerScrollBody}>
          {/* Kartu Ringkasan Akhir */}
          <section
            className={`${styles.summaryCard} ${styles[`tier_${tierKey}`]}`}
            aria-label="Ringkasan hasil kuis"
          >
            <div className={styles.summaryGlow} aria-hidden="true" />
            <span className={styles.tierBadge}>
              {summary.percent >= 80 ? (
                <FaTrophy aria-hidden="true" />
              ) : summary.percent >= 60 ? (
                <FaStar aria-hidden="true" />
              ) : (
                <FaFire aria-hidden="true" />
              )}
              <span>{tierLabel}</span>
            </span>

            <div className={styles.scoreRingWrap}>
              <svg className={styles.scoreRingSvg} viewBox="0 0 140 140" aria-hidden="true">
                <circle className={styles.scoreRingTrack} cx="70" cy="70" r={ringRadius} />
                <circle
                  className={styles.scoreRingProgress}
                  cx="70"
                  cy="70"
                  r={ringRadius}
                  stroke={ringColor}
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <div className={styles.scoreRingCenter}>
                <span className={styles.scoreNumber}>{summary.percent}%</span>
                <span className={styles.scoreUnit}>Skor</span>
              </div>
            </div>

            <div className={styles.summaryHeadingBlock}>
              <h3 className={styles.summaryTitle}>{summaryHeadline}</h3>
              <p className={styles.summarySubtitle}>
                {summary.correct} dari {totalQuestions} soal pada <strong>{quizTitle}</strong> dijawab dengan benar.
              </p>
            </div>

            <div className={styles.statsGrid}>
              <div className={`${styles.statItem} ${styles.statItemCorrect}`}>
                <FaCircleCheck className={styles.statIconCorrect} aria-hidden="true" />
                <span className={styles.statValueCorrect}>{summary.correct}</span>
                <span className={styles.statLabel}>Benar</span>
              </div>
              <div className={`${styles.statItem} ${styles.statItemWrong}`}>
                <FaCircleXmark className={styles.statIconWrong} aria-hidden="true" />
                <span className={styles.statValueWrong}>{summary.wrong}</span>
                <span className={styles.statLabel}>Salah</span>
              </div>
              <div className={styles.statItem}>
                <FaMinus className={styles.statIconEmpty} aria-hidden="true" />
                <span className={styles.statValueEmpty}>{summary.empty}</span>
                <span className={styles.statLabel}>Kosong</span>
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

            <div className={styles.summaryActions}>
              <button
                type="button"
                className={styles.navActionBtn}
                onClick={handleRetry}
              >
                <FaRotateRight aria-hidden="true" />
                <span>Ulangi</span>
              </button>
              <button
                type="button"
                className={styles.primaryActionBtn}
                onClick={onExit}
              >
                <span>Kembali ke Daftar</span>
              </button>
            </div>
          </section>

          <h4 className={styles.reviewSectionHeading}>
            Pembahasan Per Soal ({totalQuestions})
          </h4>

          {/* Kartu Review & Penjelasan Tiap Soal */}
          {questions.map((q, qIdx) => {
            const userChoice = answers[qIdx];
            const isEmpty = userChoice === undefined;
            const isCorrect = !isEmpty && Number(userChoice) === Number(q.answer);
            const options = Array.isArray(q.options) ? q.options : [];

            return (
              <article key={`${q.id || qIdx}-${qIdx}`} className={styles.reviewCard}>
                <div className={styles.reviewCardHeader}>
                  <span className={styles.questionTag}>Soal {qIdx + 1}</span>
                  {isEmpty ? (
                    <span className={styles.reviewStatusEmpty}>
                      <FaMinus aria-hidden="true" />
                      <span>Tidak Dijawab</span>
                    </span>
                  ) : isCorrect ? (
                    <span className={styles.reviewStatusCorrect}>
                      <FaCheck aria-hidden="true" />
                      <span>Benar</span>
                    </span>
                  ) : (
                    <span className={styles.reviewStatusWrong}>
                      <FaXmark aria-hidden="true" />
                      <span>Salah</span>
                    </span>
                  )}
                </div>

                <div className={styles.questionContent}>
                  <RichMathContent content={q.question} mediaList={mediaList} />
                </div>

                <div className={styles.reviewOptionsList}>
                  {options.map((opt, optIdx) => {
                    const isAnswerKey = Number(q.answer) === optIdx;
                    const isUserPick = !isEmpty && Number(userChoice) === optIdx;
                    const isWrongPick = isUserPick && !isAnswerKey;

                    return (
                      <div
                        key={optIdx}
                        className={`${styles.reviewOption} ${
                          isAnswerKey
                            ? styles.reviewOptionCorrect
                            : isWrongPick
                              ? styles.reviewOptionWrong
                              : ''
                        }`}
                      >
                        <span className={styles.optionTextWrap}>
                          <RichMathContent content={opt} mediaList={mediaList} inline />
                        </span>
                        {isAnswerKey && (
                          <span className={`${styles.reviewOptionTag} ${styles.reviewTagCorrect}`}>
                            {isUserPick ? 'Jawabanmu · Benar' : 'Kunci'}
                          </span>
                        )}
                        {isWrongPick && (
                          <span className={`${styles.reviewOptionTag} ${styles.reviewTagWrong}`}>
                            Jawabanmu
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {String(q.explanation || '').trim() && (
                  <div className={styles.explanationBox}>
                    <span className={styles.explanationLabel}>Pembahasan</span>
                    <RichMathContent content={q.explanation} mediaList={mediaList} />
                  </div>
                )}
              </article>
            );
          })}
        </main>
      )}

      {/* Modal Konfirmasi Selesai jika masih ada soal kosong */}
      {confirmFinishOpen && (
        <div
          className={styles.modalBackdrop}
          onClick={() => setConfirmFinishOpen(false)}
        >
          <div
            className={styles.modalCard}
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className={styles.modalTitle}>Akhiri Kuis?</h3>
            <p className={styles.modalBody}>
              Masih ada <strong>{unansweredCount} soal</strong> yang belum dijawab. Tetap selesaikan untuk melihat hasil dan pembahasan?
            </p>
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.navActionBtn}
                onClick={() => setConfirmFinishOpen(false)}
              >
                Lanjut Kerjakan
              </button>
              <button
                type="button"
                className={styles.finishActionBtn}
                style={{ flex: 'unset', maxWidth: 'none' }}
                onClick={handleConfirmFinish}
              >
                Ya, Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Keluar saat kuis sedang berlangsung */}
      {confirmExitOpen && (
        <div
          className={styles.modalBackdrop}
          onClick={() => setConfirmExitOpen(false)}
        >
          <div
            className={styles.modalCard}
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className={styles.modalTitle}>Keluar dari Kuis?</h3>
            <p className={styles.modalBody}>
              {answeredCount > 0
                ? 'Jawaban yang sudah dipilih belum disimpan jika Anda keluar sekarang.'
                : 'Anda sedang berada di dalam sesi quiz. Yakin ingin keluar sekarang?'}
            </p>
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.navActionBtn}
                onClick={() => setConfirmExitOpen(false)}
              >
                Batal
              </button>
              <button
                type="button"
                className={styles.primaryActionBtn}
                style={{ flex: 'unset', maxWidth: 'none' }}
                onClick={() => {
                  setConfirmExitOpen(false);
                  onExit();
                }}
              >
                Ya, Keluar
              </button>
            </div>
          </div>
        </div>
      )}
      {submitted && burstCount > 0 && <CelebrationBurst key={burstCount} />}

      <ShareResultModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        payload={sharePayload}
      />
    </div>
  );
};

export default QuizPlayer;
