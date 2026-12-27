// client/src/pages/QuizPage.jsx
// Halaman pemilihan mata pelajaran, paket quiz (Q1 / Paket 1), daftar kuis aktif,
// dan pengerjaan kuis langsung dari koleksi Firestore `quiz`.

import React, { useState, useEffect, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebaseConfig';
import styles from './QuizPage.module.css';
import { toast } from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { getLevelMeta, resolveUserLearningLevel } from '../constants/learningLevel';
import QuizPlayer from '../components/ui/QuizPlayer';
import {
  fetchQuizMapelWithCountsForUser,
  fetchPaketListWithQuizCount,
  fetchActiveQuizSetsInPaket,
  fetchMediaInPaket,
  formatPaketLabel,
  formatPaketShortCode,
  formatQuizFirestoreError,
} from '../services/quizAdminService';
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
  FaLayerGroup,
  FaSpinner,
  FaListCheck,
} from 'react-icons/fa6';

const getMapelMeta = (mapelId) => {
  const key = String(mapelId || '').toUpperCase();
  if (key === 'MTK') {
    return {
      icon: <FaCalculator aria-hidden="true" />,
      desc: 'Uji kemampuan aljabar & hitungan',
    };
  }
  if (key === 'IPA') {
    return {
      icon: <FaFlask aria-hidden="true" />,
      desc: 'Uji pemahaman fisika & biologi',
    };
  }
  if (key === 'IPS') {
    return {
      icon: <FaEarthAsia aria-hidden="true" />,
      desc: 'Uji wawasan sejarah & geografi',
    };
  }
  if (key === 'EN') {
    return {
      icon: <FaLanguage aria-hidden="true" />,
      desc: 'Uji tenses & reading skill',
    };
  }
  if (key === 'ID') {
    return {
      icon: <FaBook aria-hidden="true" />,
      desc: 'Uji tata bahasa & ejaan baku',
    };
  }
  return {
    icon: <FaLayerGroup aria-hidden="true" />,
    desc: 'Latihan soal pilihan ganda',
  };
};

const QuizPage = () => {
  const { currentUser } = useAuth();
  const outletContext = useOutletContext();
  const setHideBottomNav = outletContext?.setHideBottomNav;
  const setExitGuard = outletContext?.setExitGuard;

  const activeLevel = resolveUserLearningLevel(currentUser);
  const activeLevelMeta = getLevelMeta(activeLevel);

  // 0: Pilih Mapel, 1: Pilih Paket Quiz, 2: Pilih Kuis dalam Paket, 3: Mengerjakan Kuis
  const [viewLevel, setViewLevel] = useState(0);
  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [paketList, setPaketList] = useState([]);
  const [selectedPaket, setSelectedPaket] = useState(null);
  const [quizSets, setQuizSets] = useState([]);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [activeMediaList, setActiveMediaList] = useState([]);

  const [loading, setLoading] = useState(true);
  const [startingQuiz, setStartingQuiz] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [liveScore, setLiveScore] = useState(() => Number(currentUser?.score ?? 0));
  const [liveStreak, setLiveStreak] = useState(() => Number(currentUser?.streak ?? 0));

  // Sembunyikan bottom dock saat sedang mengerjakan kuis atau melihat hasil
  useEffect(() => {
    if (typeof setHideBottomNav !== 'function') return undefined;
    setHideBottomNav(viewLevel === 3);
    return () => setHideBottomNav(false);
  }, [viewLevel, setHideBottomNav]);

  // Pasang konfirmasi keluar saat berpindah menu bawah ketika berada di dalam Quiz
  useEffect(() => {
    if (typeof setExitGuard !== 'function') return undefined;
    if (viewLevel >= 1) {
      setExitGuard({
        enabled: true,
        title: viewLevel === 3 ? 'Keluar dari Quiz?' : 'Keluar dari Menu Quiz?',
        message:
          viewLevel === 3
            ? 'Jawaban quiz Anda belum disimpan jika keluar sekarang.'
            : 'Anda sedang berada di dalam menu Quiz. Yakin ingin keluar sekarang?',
      });
    } else {
      setExitGuard(null);
    }
    return () => setExitGuard(null);
  }, [viewLevel, setExitGuard]);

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

  // Muat daftar mata pelajaran dari koleksi Firestore `quiz` sesuai jalur belajar dari menu Belajar
  const loadSubjects = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const list = await fetchQuizMapelWithCountsForUser(activeLevel);
      setSubjects(list);
    } catch (error) {
      console.error('Gagal memuat daftar mapel quiz:', error);
      setLoadError(
        formatQuizFirestoreError(error, 'Gagal memuat daftar mata pelajaran quiz.')
      );
    } finally {
      setLoading(false);
    }
  }, [activeLevel]);

  useEffect(() => {
    loadSubjects();
  }, [loadSubjects]);

  const handleSelectSubject = async (subject) => {
    setSelectedSubject(subject);
    setSelectedPaket(null);
    setQuizSets([]);
    setPaketList([]);
    setViewLevel(1);
    setLoading(true);
    setLoadError('');
    try {
      const list = await fetchPaketListWithQuizCount(subject.mapelId, activeLevel);
      setPaketList(list);
    } catch (error) {
      console.error('Gagal memuat daftar paket quiz:', error);
      setLoadError(
        formatQuizFirestoreError(error, 'Gagal memuat daftar paket quiz.')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSelectPaket = async (paket) => {
    if (!selectedSubject) return;
    setSelectedPaket(paket);
    setQuizSets([]);
    setViewLevel(2);
    setLoading(true);
    setLoadError('');
    try {
      const [items, media] = await Promise.all([
        fetchActiveQuizSetsInPaket(selectedSubject.mapelId, paket.id, activeLevel),
        fetchMediaInPaket(selectedSubject.mapelId, paket.id).catch(() => []),
      ]);
      setQuizSets(items);
      setActiveMediaList(media);
    } catch (error) {
      console.error('Gagal memuat daftar kuis dalam paket:', error);
      setLoadError(
        formatQuizFirestoreError(error, 'Gagal memuat daftar kuis dalam paket.')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleStartQuiz = async (quizDoc) => {
    const questions = Array.isArray(quizDoc?.soal) ? quizDoc.soal : [];
    if (questions.length === 0) {
      toast.error('Kuis ini belum memiliki soal.');
      return;
    }
    setStartingQuiz(true);
    try {
      let media = activeMediaList;
      if (selectedSubject && selectedPaket && media.length === 0) {
        media = await fetchMediaInPaket(selectedSubject.mapelId, selectedPaket.id).catch(() => []);
        setActiveMediaList(media);
      }
      setActiveQuiz(quizDoc);
      setViewLevel(3);
    } finally {
      setStartingQuiz(false);
    }
  };

  const handleExitPlayer = () => {
    setActiveQuiz(null);
    setViewLevel(2);
  };

  if (viewLevel === 3 && activeQuiz && selectedSubject && selectedPaket) {
    return (
      <QuizPlayer
        quizTitle={activeQuiz.judul || 'Kuis'}
        paketLabel={`${selectedSubject.mapelNama} · ${formatPaketShortCode(selectedPaket)} · ${formatPaketLabel(selectedPaket)}`}
        questions={Array.isArray(activeQuiz.soal) ? activeQuiz.soal : []}
        mediaList={activeMediaList}
        onExit={handleExitPlayer}
      />
    );
  }

  const selectedMeta = selectedSubject ? getMapelMeta(selectedSubject.mapelId) : null;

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

        {viewLevel === 0 && (
          <div className={styles.sectionTitleArea}>
            <div className={styles.sectionTitleRow}>
              <h4>Pilih Tantangan Quiz</h4>
              <span className={styles.activeLevelTag} title="Otomatis mengikuti pilihan di menu Belajar">
                <FaLayerGroup aria-hidden="true" />
                <span>{activeLevelMeta.label}</span>
              </span>
            </div>
            <p>Otomatis menyesuaikan jalur belajar aktifmu dari menu Belajar.</p>
          </div>
        )}

        {viewLevel === 1 && selectedSubject && (
          <div className={styles.headerNavLevelOne}>
            <button
              type="button"
              className={styles.backLevelBtn}
              onClick={() => {
                setViewLevel(0);
                setLoadError('');
              }}
            >
              <FaArrowLeft aria-hidden="true" /> Kembali
            </button>
            <div className={styles.subjectIndicatorBadge}>
              {selectedMeta?.icon} <span>{selectedSubject.mapelNama}</span>
            </div>
          </div>
        )}

        {viewLevel === 2 && selectedSubject && selectedPaket && (
          <div className={styles.headerNavLevelOne}>
            <button
              type="button"
              className={styles.backLevelBtn}
              onClick={() => {
                setViewLevel(1);
                setLoadError('');
              }}
            >
              <FaArrowLeft aria-hidden="true" /> {selectedSubject.mapelNama}
            </button>
            <div className={styles.subjectIndicatorBadge}>
              <span>{formatPaketShortCode(selectedPaket)} · {selectedPaket.judul}</span>
            </div>
          </div>
        )}
      </div>

      {/* Area Scroll Khusus Daftar */}
      <div className={styles.quizMainContentScrollable}>
        {loadError && <div className={styles.errorBanner}>{loadError}</div>}

        {viewLevel === 0 && (
          loading ? (
            <div className={styles.loadingStateArea}>
              <FaSpinner className={styles.spinnerLoadingIcon} aria-hidden="true" />
              <p>Memuat mata pelajaran quiz...</p>
            </div>
          ) : (
            <div className={styles.mapelGridContainer}>
              {subjects.map((mapel) => {
                const meta = getMapelMeta(mapel.mapelId);
                return (
                  <button
                    key={mapel.mapelId}
                    type="button"
                    className={styles.mapelCardItem}
                    onClick={() => handleSelectSubject(mapel)}
                  >
                    <span className={styles.iconCircleBox}>{meta.icon}</span>
                    <div className={styles.mapelMetaDetails}>
                      <h3>{mapel.mapelNama}</h3>
                      <p>
                        {mapel.paketCount > 0
                          ? `${mapel.paketCount} paket · ${mapel.quizCount} kuis aktif`
                          : meta.desc}
                      </p>
                    </div>
                    <span className={styles.arrowChevronGo}>
                      <FaChevronRight aria-hidden="true" />
                    </span>
                  </button>
                );
              })}
            </div>
          )
        )}

        {viewLevel === 1 && selectedSubject && (
          <div className={styles.quizListWrapper}>
            {loading ? (
              <div className={styles.loadingStateArea}>
                <FaSpinner className={styles.spinnerLoadingIcon} aria-hidden="true" />
                <p>Memuat paket quiz...</p>
              </div>
            ) : paketList.length > 0 ? (
              paketList.map((paket) => (
                <button
                  key={paket.id}
                  type="button"
                  className={styles.chapterQuizItemRow}
                  onClick={() => handleSelectPaket(paket)}
                >
                  <div className={styles.quizLeftMetaBox}>
                    <div className={styles.quizNumberIndicator}>
                      {formatPaketShortCode(paket)}
                    </div>
                    <div className={styles.quizTitleMetaTxt}>
                      <h5>{paket.judul}</h5>
                      <span className={styles.quizTargetSub}>
                        {formatPaketLabel(paket)} · {paket.quizCount} kuis · {paket.totalSoal} soal
                      </span>
                    </div>
                  </div>

                  <div className={styles.quizRightActionZone}>
                    <FaChevronRight className={styles.arrowGoQuiz} aria-hidden="true" />
                  </div>
                </button>
              ))
            ) : (
              <div className={styles.emptyStateContainer}>
                <p>Belum ada paket quiz tersedia untuk mata pelajaran ini.</p>
              </div>
            )}
          </div>
        )}

        {viewLevel === 2 && selectedSubject && selectedPaket && (
          <div className={styles.quizListWrapper}>
            {loading ? (
              <div className={styles.loadingStateArea}>
                <FaSpinner className={styles.spinnerLoadingIcon} aria-hidden="true" />
                <p>Memuat daftar kuis...</p>
              </div>
            ) : quizSets.length > 0 ? (
              quizSets.map((quiz, idx) => {
                const totalSoal = Array.isArray(quiz.soal)
                  ? quiz.soal.length
                  : Number(quiz.questionCount) || 0;
                return (
                  <button
                    key={quiz.id}
                    type="button"
                    className={styles.chapterQuizItemRow}
                    onClick={() => handleStartQuiz(quiz)}
                    disabled={startingQuiz}
                  >
                    <div className={styles.quizLeftMetaBox}>
                      <div className={styles.quizNumberIndicator}>
                        <FaListCheck aria-hidden="true" />
                      </div>
                      <div className={styles.quizTitleMetaTxt}>
                        <h5>{quiz.judul || `Kuis ${idx + 1}`}</h5>
                        <span className={styles.quizTargetSub}>
                          {totalSoal} soal · Hasil & pembahasan di akhir
                        </span>
                      </div>
                    </div>

                    <div className={styles.quizRightActionZone}>
                      <FaChevronRight className={styles.arrowGoQuiz} aria-hidden="true" />
                    </div>
                  </button>
                );
              })
            ) : (
              <div className={styles.emptyStateContainer}>
                <p>Belum ada kuis aktif di dalam {formatPaketLabel(selectedPaket)}.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default QuizPage;
