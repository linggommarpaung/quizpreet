// client/src/pages/QuizPage.jsx
// Halaman pemilihan mata pelajaran dan daftar paket kuis (dailyPaths).

import React, { useState, useEffect } from 'react';
import styles from './QuizPage.module.css';
import { toast } from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { getDummyDailyPaths } from '../data/dummyData';
import {
  FaStar,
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

// Daftar mata pelajaran statis agar langsung tampil tanpa menunggu fetch
const SUBJECTS_DATA = [
  { id: 'mtk', name: 'Matematika', icon: <FaCalculator />, color: '#ef4444', desc: 'Uji kemampuan aljabar & hitungan' },
  { id: 'ipa', name: 'Sains (IPA)', icon: <FaFlask />, color: '#10b981', desc: 'Uji pemahaman fisika & biologi' },
  { id: 'ips', name: 'IPS', icon: <FaEarthAsia />, color: '#f59e0b', desc: 'Uji wawasan sejarah & geografi' },
  { id: 'bing', name: 'Bahasa Inggris', icon: <FaLanguage />, color: '#1d90f5', desc: 'Uji tenses & reading skill' },
  { id: 'indonesia', name: 'Bahasa Indonesia', icon: <FaBook />, color: '#8b5cf6', desc: 'Uji tata bahasa & ejaan baku' }
];

const QuizPage = () => {
  const { currentUser } = useAuth();
  const [fullscreenLevel, setFullscreenLevel] = useState(0); // 0: Pilih Mapel, 1: Daftar Paket
  const [selectedSubject, setSelectedSubject] = useState(null);

  const [allQuizzes, setAllQuizzes] = useState(() => getDummyDailyPaths());
  const [loading, setLoading] = useState(false);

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
      {/* Ringkasan XP & Streak di bagian atas */}
      <div className={styles.premiumHeaderSummary}>
        <div className={styles.xpBalanceBlock}>
          <div className={styles.xpDisplayRow}>
            <div className={styles.statBoxItem}>
              <FaStar className={styles.starIconScore} />
              <div className={styles.statBoxMeta}>
                <span className={styles.xpLabelTitle}>Poin XP</span>
                <h5>{currentUser?.xp || 0} XP</h5>
              </div>
            </div>

            <div className={styles.dividerLine} />

            <div className={styles.statBoxItem}>
              <FaFire className={styles.fireIconStreak} />
              <div className={styles.statBoxMeta}>
                <span className={styles.xpLabelTitle}>Streak</span>
                <h5>3 Hari</h5>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Konten utama yang dapat di-scroll */}
      <div className={styles.quizMainContentScrollable}>
        {fullscreenLevel === 0 && (
          <div className={styles.levelZeroContainer}>
            <div className={styles.sectionTitleArea}>
              <h4>Pilih Tantangan Kuis</h4>
              <p>Asah kemampuan belajarmu dengan paket latihan soal pilihan ganda.</p>
            </div>

            <div className={styles.mapelGridContainer}>
              {SUBJECTS_DATA.map((mapel) => (
                <div
                  key={mapel.id}
                  className={styles.mapelCardItem}
                  onClick={() => handleSelectSubject(mapel)}
                >
                  <div
                    className={styles.iconCircleBox}
                    style={{ backgroundColor: `${mapel.color}14`, color: mapel.color }}
                  >
                    {mapel.icon}
                  </div>
                  <div className={styles.mapelMetaDetails}>
                    <h3>{mapel.name}</h3>
                    <p>{mapel.desc}</p>
                  </div>
                  <div className={styles.arrowChevronGo}>
                    <FaChevronRight />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {fullscreenLevel === 1 && selectedSubject && (
          <div className={styles.levelOneContainer}>
            <div className={styles.headerNavLevelOne}>
              <button
                type="button"
                className={styles.backLevelBtn}
                onClick={() => setFullscreenLevel(0)}
              >
                <FaArrowLeft /> Kembali
              </button>
              <div className={styles.subjectIndicatorBadge} style={{ color: selectedSubject.color }}>
                {selectedSubject.icon} <span>{selectedSubject.name}</span>
              </div>
            </div>

            <div className={styles.quizListWrapper}>
              {loading && allQuizzes.length === 0 ? (
                <div className={styles.loadingStateArea}>
                  <FaSpinner className={styles.spinnerLoadingIcon} />
                  <p>Memuat paket soal...</p>
                </div>
              ) : filteredQuizzes.length > 0 ? (
                filteredQuizzes.map((quiz, idx) => (
                  <div
                    key={quiz.id}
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
                      <FaChevronRight className={styles.arrowGoQuiz} />
                    </div>
                  </div>
                ))
              ) : (
                <div className={styles.emptyStateContainer}>
                  <p>Belum ada paket kuis dailyPaths tersedia untuk mata pelajaran ini.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default QuizPage;
