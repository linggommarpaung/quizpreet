// client/src/pages/QuizPage.jsx
// Halaman pemilihan mata pelajaran dan daftar paket kuis (dailyPaths).

import React, { useState, useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebaseConfig';
import styles from './QuizPage.module.css';
import { toast } from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { getDummyDailyPaths } from '../data/dummyData';
import {
  FaTrophy,
  FaFire,
  FaChevronRight,
  FaArrowLeft,
  FaCalculator,
  FaFlask,
  FaEarthAsia,
  FaLanguage,
  FaBook,
  FaSpinner
} from 'react-icons/fa6';

// Daftar mata pelajaran statis dengan satu tema warna seragam
const SUBJECTS_DATA = [
  { id: 'mtk', name: 'Matematika', icon: <FaCalculator aria-hidden="true" />, desc: 'Uji kemampuan aljabar & hitungan' },
  { id: 'ipa', name: 'Sains (IPA)', icon: <FaFlask aria-hidden="true" />, desc: 'Uji pemahaman fisika & biologi' },
  { id: 'ips', name: 'IPS', icon: <FaEarthAsia aria-hidden="true" />, desc: 'Uji wawasan sejarah & geografi' },
  { id: 'bing', name: 'Bahasa Inggris', icon: <FaLanguage aria-hidden="true" />, desc: 'Uji tenses & reading skill' },
  { id: 'indonesia', name: 'Bahasa Indonesia', icon: <FaBook aria-hidden="true" />, desc: 'Uji tata bahasa & ejaan baku' }
];

const QuizPage = () => {
  const { currentUser } = useAuth();
  const [fullscreenLevel, setFullscreenLevel] = useState(0); // 0: Pilih Mapel, 1: Daftar Paket
  const [selectedSubject, setSelectedSubject] = useState(null);

  const [allQuizzes, setAllQuizzes] = useState(() => getDummyDailyPaths());
  const [loading, setLoading] = useState(false);
  const [liveScore, setLiveScore] = useState(() => Number(currentUser?.score ?? 0));
  const [liveStreak, setLiveStreak] = useState(() => Number(currentUser?.streak ?? 0));

  // Sinkronkan score & streak secara real-time dari Firestore users/{uid}
  useEffect(() => {
    setLiveScore(Number(currentUser?.score ?? 0));
    setLiveStreak(Number(currentUser?.streak ?? 0));
    if (!currentUser?.uid) return undefined;

    const userRef = doc(db, 'users', currentUser.uid);
    const unsubscribe = onSnapshot(
      userRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        setLiveScore(Number(data?.score ?? 0));
        setLiveStreak(Number(data?.streak ?? 0));
      },
      (err) => {
        console.error('Gagal menyinkronkan score dari Firestore:', err);
      }
    );

    return () => unsubscribe();
  }, [currentUser?.uid, currentUser?.score, currentUser?.streak]);

  // [DUMMY SEMENTARA] Collection `dailyPaths` sedang nonaktif di Firestore
  useEffect(() => {
    setAllQuizzes(getDummyDailyPaths());
    setLoading(false);
  }, []);

  const filteredQuizzes = selectedSubject
    ? allQuizzes
        .filter((quiz) => quiz.mapelId === selectedSubject.id)
        .sort((a, b) => Number(a.themeNumber || 0) - Number(b.themeNumber || 0))
    : [];

  const handleSelectSubject = (subject) => {
    setSelectedSubject(subject);
    setFullscreenLevel(1);
  };

  const handleStartQuiz = (quizTitle) => {
    toast.success(`Memulai ${quizTitle}!`);
  };

  return (
    <div className={styles.quizWrapperPage}>
      {/* Bagian Atas Sticky: Ringkasan Score & Streak + Judul/Navigasi */}
      <div className={styles.stickyHeaderGroup}>
        <div className={styles.premiumHeaderSummary}>
          <div className={styles.xpBalanceBlock}>
            <div className={styles.xpDisplayRow}>
              <div className={styles.statBoxItem}>
                <span className={styles.statIconWrap}>
                  <FaTrophy className={styles.statThemeIcon} aria-hidden="true" />
                </span>
                <div className={styles.statBoxMeta}>
                  <span className={styles.xpLabelTitle}>Score</span>
                  <h5>{liveScore.toLocaleString('id-ID')}</h5>
                </div>
              </div>

              <div className={styles.dividerLine} />

              <div className={styles.statBoxItem}>
                <span className={styles.statIconWrap}>
                  <FaFire className={styles.statThemeIcon} aria-hidden="true" />
                </span>
                <div className={styles.statBoxMeta}>
                  <span className={styles.xpLabelTitle}>Streak</span>
                  <h5>{liveStreak} Hari</h5>
                </div>
              </div>
            </div>
          </div>
        </div>

        {fullscreenLevel === 0 && (
          <div className={styles.sectionTitleArea}>
            <h4>Pilih Tantangan Kuis</h4>
            <p>Asah kemampuan belajarmu dengan paket latihan soal pilihan ganda.</p>
          </div>
        )}

        {fullscreenLevel === 1 && selectedSubject && (
          <div className={styles.headerNavLevelOne}>
            <button
              type="button"
              className={styles.backLevelBtn}
              onClick={() => setFullscreenLevel(0)}
            >
              <FaArrowLeft aria-hidden="true" /> Kembali
            </button>
            <div className={styles.subjectIndicatorBadge}>
              {selectedSubject.icon} <span>{selectedSubject.name}</span>
            </div>
          </div>
        )}
      </div>

      {/* Area Scroll Khusus Daftar (Judul tetap diam di atas) */}
      <div className={styles.quizMainContentScrollable}>
        {fullscreenLevel === 0 && (
          <div className={styles.mapelGridContainer}>
            {SUBJECTS_DATA.map((mapel) => (
              <button
                key={mapel.id}
                type="button"
                className={styles.mapelCardItem}
                onClick={() => handleSelectSubject(mapel)}
              >
                <span className={styles.iconCircleBox}>
                  {mapel.icon}
                </span>
                <div className={styles.mapelMetaDetails}>
                  <h3>{mapel.name}</h3>
                  <p>{mapel.desc}</p>
                </div>
                <span className={styles.arrowChevronGo}>
                  <FaChevronRight aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>
        )}

        {fullscreenLevel === 1 && selectedSubject && (
          <div className={styles.quizListWrapper}>
            {loading && allQuizzes.length === 0 ? (
              <div className={styles.loadingStateArea}>
                <FaSpinner className={styles.spinnerLoadingIcon} aria-hidden="true" />
                <p>Memuat paket soal...</p>
              </div>
            ) : filteredQuizzes.length > 0 ? (
              filteredQuizzes.map((quiz, idx) => (
                <button
                  key={quiz.id}
                  type="button"
                  className={styles.chapterQuizItemRow}
                  onClick={() => handleStartQuiz(`Kuis Bab ${quiz.themeNumber || idx + 1}: ${quiz.theme}`)}
                >
                  <div className={styles.quizLeftMetaBox}>
                    <div className={styles.quizNumberIndicator}>
                      Q{quiz.themeNumber || idx + 1}
                    </div>
                    <div className={styles.quizTitleMetaTxt}>
                      <h5>{quiz.theme}</h5>
                      <span className={styles.quizTargetSub}>Total: {quiz.units?.length || 0} Soal</span>
                    </div>
                  </div>

                  <div className={styles.quizRightActionZone}>
                    <FaChevronRight className={styles.arrowGoQuiz} aria-hidden="true" />
                  </div>
                </button>
              ))
            ) : (
              <div className={styles.emptyStateContainer}>
                <p>Belum ada paket kuis tersedia untuk mata pelajaran ini.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default QuizPage;
