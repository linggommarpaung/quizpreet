// client/src/pages/ForumPage.jsx
// Halaman Belajar / Pustaka Materi langsung tanpa tab navigasi atas.
// Terhubung ke Firestore: materi/{mapelId}/{babId}/{uid}

import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import ChapterList from '../components/ui/ChapterList';
import MateriInBabList from '../components/ui/MateriInBabList';
import HtmlMateriViewer from '../components/ui/HtmlMateriViewer';
import MateriLatihanPage from '../components/ui/MateriLatihanPage';
import ConfirmExitModal from '../components/ui/ConfirmExitModal';
import { useAuth } from '../contexts/AuthContext';
import {
  LEARNING_LEVELS,
  getLevelMeta,
  resolveUserLearningLevel,
} from '../constants/learningLevel';
import {
  fetchMapelWithCountsForUser,
  fetchBabListWithMateriCount,
  fetchActiveMateriInBab,
  fetchMediaInBab,
  formatFirestoreError,
} from '../services/materiAdminService';
import styles from './ForumPage.module.css';
import {
  FaChevronRight,
  FaCalculator,
  FaFlask,
  FaEarthAsia,
  FaLanguage,
  FaFont,
  FaBookOpen,
  FaSpinner,
  FaLayerGroup,
} from 'react-icons/fa6';

const getSubjectIcon = (mapelId) => {
  const code = String(mapelId || '').toUpperCase();
  if (code === 'MTK') return <FaCalculator aria-hidden="true" />;
  if (code === 'IPA') return <FaFlask aria-hidden="true" />;
  if (code === 'IPS') return <FaEarthAsia aria-hidden="true" />;
  if (code === 'EN' || code === 'INGGRIS') return <FaLanguage aria-hidden="true" />;
  if (code === 'ID' || code === 'INDONESIA') return <FaFont aria-hidden="true" />;
  return <FaBookOpen aria-hidden="true" />;
};

const ForumPage = () => {
  const { currentUser, updateLearningLevel } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const outletContext = useOutletContext();
  const setExitGuard = outletContext?.setExitGuard;

  const activeLevel = resolveUserLearningLevel(currentUser);
  const activeLevelMeta = getLevelMeta(activeLevel);

  // 0 = Daftar Mapel, 1 = Daftar Bab, 2 = Daftar Materi di Bab, 3 = Baca Materi HTML, 4 = Latihan Soal
  const [viewLevel, setViewLevel] = useState(0);
  const [exitModal, setExitModal] = useState(null); // { title, message, onConfirm }
  const [latihanFinished, setLatihanFinished] = useState(false);

  // Pasang konfirmasi keluar saat user berpindah tab bawah ketika sedang di dalam menu Belajar
  useEffect(() => {
    if (typeof setExitGuard !== 'function') return undefined;
    if (viewLevel === 4 && latihanFinished) {
      setExitGuard(null);
      return () => setExitGuard(null);
    }
    if (viewLevel >= 1) {
      setExitGuard({
        enabled: true,
        title: viewLevel === 4 ? 'Keluar dari Latihan Soal?' : viewLevel === 3 ? 'Keluar dari Materi?' : 'Keluar dari Belajar?',
        message:
          viewLevel === 4
            ? 'Progres latihan soal Anda belum disimpan jika keluar sekarang.'
            : viewLevel === 3
              ? 'Anda sedang membaca materi. Yakin ingin keluar sekarang?'
              : 'Anda sedang berada di dalam menu Belajar. Yakin ingin keluar sekarang?',
      });
    } else {
      setExitGuard(null);
    }
    return () => setExitGuard(null);
  }, [viewLevel, latihanFinished, setExitGuard]);

  // Jika ada tautan lama mengarah ke tab chat, alihkan langsung ke halaman /chat baru
  useEffect(() => {
    const incomingTab = location.state?.openTab;
    const incomingChatUid = location.state?.openChatUserId;
    if (incomingTab === 'chat' || incomingChatUid) {
      navigate('/chat', {
        replace: true,
        state: incomingChatUid ? { openChatUserId: incomingChatUid } : null,
      });
    }
  }, [location.state, navigate]);

  // State Mapel (Level 0)
  const [subjects, setSubjects] = useState([]);
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [subjectsError, setSubjectsError] = useState('');

  // State Bab (Level 1)
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [chapters, setChapters] = useState([]);
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [chaptersError, setChaptersError] = useState('');

  // State Materi dalam Bab (Level 2)
  const [selectedBab, setSelectedBab] = useState(null);
  const [materiList, setMateriList] = useState([]);
  const [loadingMateri, setLoadingMateri] = useState(false);
  const [materiError, setMateriError] = useState('');

  // State Pembaca HTML (Level 3)
  const [selectedMateri, setSelectedMateri] = useState(null);
  const [mediaList, setMediaList] = useState([]);

  // Muat daftar mapel beserta jumlah bab & materi aktif sesuai jalur belajar pengguna
  useEffect(() => {
    let active = true;
    const loadSubjects = async () => {
      setLoadingSubjects(true);
      setSubjectsError('');
      try {
        const list = await fetchMapelWithCountsForUser(activeLevel);
        if (!active) return;
        setSubjects(list);
      } catch (error) {
        console.error('Gagal memuat daftar mapel:', error);
        if (!active) return;
        setSubjectsError(formatFirestoreError(error, 'Gagal memuat daftar mata pelajaran.'));
      } finally {
        if (active) setLoadingSubjects(false);
      }
    };

    loadSubjects();
    return () => {
      active = false;
    };
  }, [activeLevel]);

  const handleChangeLevel = (nextLevel) => {
    if (nextLevel === activeLevel) return;
    if (typeof updateLearningLevel === 'function') {
      updateLearningLevel(nextLevel);
    }
  };

  const handleSelectSubject = async (sub) => {
    setSelectedSubject(sub);
    setSelectedBab(null);
    setSelectedMateri(null);
    setChapters([]);
    setChaptersError('');
    setViewLevel(1);
    setLoadingChapters(true);

    try {
      const list = await fetchBabListWithMateriCount(sub.mapelId, activeLevel);
      setChapters(list);
    } catch (error) {
      console.error('Gagal memuat daftar bab:', error);
      setChaptersError(formatFirestoreError(error, 'Gagal memuat daftar bab.'));
    } finally {
      setLoadingChapters(false);
    }
  };

  const handleBackFromSubject = () => {
    setViewLevel(0);
    setSelectedSubject(null);
    setSelectedBab(null);
    setSelectedMateri(null);
    setChapters([]);
    setMateriList([]);
    setMediaList([]);
  };

  const handleSelectChapter = async (bab) => {
    setSelectedBab(bab);
    setSelectedMateri(null);
    setMateriList([]);
    setMediaList([]);
    setMateriError('');
    setViewLevel(2);
    setLoadingMateri(true);

    try {
      const [items, babMedia] = await Promise.all([
        fetchActiveMateriInBab(selectedSubject.mapelId, bab.id, activeLevel),
        fetchMediaInBab(selectedSubject.mapelId, bab.id).catch(() => []),
      ]);
      setMateriList(items);
      setMediaList(babMedia);
    } catch (error) {
      console.error('Gagal memuat daftar materi bab:', error);
      setMateriError(formatFirestoreError(error, 'Gagal memuat daftar materi di bab ini.'));
    } finally {
      setLoadingMateri(false);
    }
  };

  const handleBackFromBab = () => {
    setViewLevel(1);
    setSelectedBab(null);
    setSelectedMateri(null);
    setMateriList([]);
    setMediaList([]);
  };

  const handleSelectMateri = (item) => {
    setSelectedMateri(item);
    setViewLevel(3);
  };

  const handleBackFromReader = () => {
    setExitModal({
      title: 'Keluar dari Materi?',
      message: 'Anda sedang membaca materi. Yakin ingin kembali ke daftar materi?',
      onConfirm: () => {
        setExitModal(null);
        setViewLevel(2);
        setSelectedMateri(null);
      },
    });
  };

  const handleBackFromLatihan = (canExitDirectly = false) => {
    if (canExitDirectly === true) {
      setLatihanFinished(false);
      setViewLevel(3);
      return;
    }
    setExitModal({
      title: 'Keluar dari Latihan Soal?',
      message: 'Jawaban latihan soal Anda belum disimpan jika keluar sekarang.',
      onConfirm: () => {
        setExitModal(null);
        setLatihanFinished(false);
        setViewLevel(3);
      },
    });
  };

  return (
    <div
      className={`${styles.forumWrapperPage} ${viewLevel >= 1 ? styles.fullscreenOverlayMode : ''}`}
    >
      {/* LEVEL 1: DAFTAR BAB */}
      {viewLevel === 1 && selectedSubject && (
        <ChapterList
          selectedSubject={selectedSubject}
          handleBackFromSubject={handleBackFromSubject}
          loadingChapters={loadingChapters}
          chapters={chapters}
          chaptersError={chaptersError}
          handleSelectChapter={handleSelectChapter}
        />
      )}

      {/* LEVEL 2: DAFTAR MATERI DI DALAM BAB */}
      {viewLevel === 2 && selectedSubject && selectedBab && (
        <MateriInBabList
          selectedSubject={selectedSubject}
          selectedBab={selectedBab}
          loadingMateri={loadingMateri}
          materiError={materiError}
          materiList={materiList}
          onBack={handleBackFromBab}
          onSelectMateri={handleSelectMateri}
        />
      )}

      {/* LEVEL 3: PEMBACA MATERI HTML */}
      {viewLevel === 3 && selectedSubject && selectedBab && selectedMateri && (
        <HtmlMateriViewer
          mapelId={selectedSubject.mapelId}
          mapelNama={selectedSubject.mapelNama}
          bab={selectedBab}
          materi={selectedMateri}
          materiList={materiList}
          mediaList={mediaList}
          onBack={handleBackFromReader}
          onSelectMateri={handleSelectMateri}
          onStartLatihan={() => setViewLevel(4)}
        />
      )}

      {/* LEVEL 4: HALAMAN LATIHAN SOAL */}
      {viewLevel === 4 && selectedSubject && selectedBab && selectedMateri && (() => {
        const currentIdx = materiList.findIndex((item) => item.id === selectedMateri.id);
        const nextMateri =
          currentIdx >= 0 && currentIdx < materiList.length - 1 ? materiList[currentIdx + 1] : null;
        return (
          <MateriLatihanPage
            mapelId={selectedSubject.mapelId}
            bab={selectedBab}
            materi={selectedMateri}
            mediaList={mediaList}
            nextMateri={nextMateri}
            onBackToMateri={handleBackFromLatihan}
            onSelectNextMateri={(nextItem) => {
              setLatihanFinished(false);
              handleSelectMateri(nextItem);
            }}
            onFinishChange={setLatihanFinished}
          />
        );
      })()}

      {/* LEVEL 0: LANGSUNG TAMPILAN DAFTAR MATA PELAJARAN MATERI */}
      {viewLevel === 0 && (
        <div className={styles.hubContentPanel}>
          <div className={styles.materiInnerLayout}>
            <div className={styles.selectionStandardGrid}>
              <header className={styles.directMateriHeader}>
                <h1 className={styles.sectionHeaderTitle}>Belajar &amp; Materi</h1>
                <p className={styles.sectionHeaderSub}>Pilih mata pelajaran untuk mulai membaca</p>
              </header>

              <section className={styles.levelSwitcherCard} aria-label="Jalur belajar">
                <div className={styles.levelSwitcherHead}>
                  <span className={styles.levelSwitcherTitle}>
                    <FaLayerGroup aria-hidden="true" />
                    <span>Jalur Belajar</span>
                  </span>
                  <span className={styles.levelSwitcherHint}>{activeLevelMeta.desc}</span>
                </div>
                <div className={styles.levelSegmented} role="radiogroup" aria-label="Pilih jalur belajar">
                  {LEARNING_LEVELS.map((lvl) => {
                    const isActive = activeLevel === lvl.id;
                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        className={`${styles.levelOptionBtn} ${isActive ? styles.levelOptionBtnActive : ''}`}
                        onClick={() => handleChangeLevel(lvl.id)}
                      >
                        {lvl.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              <div className={styles.subjectBoxRow}>
                {loadingSubjects ? (
                  <div className={styles.loadingStateBlock}>
                    <FaSpinner className={styles.spinnerIconAnim} aria-hidden="true" />
                    <p>Memuat mata pelajaran...</p>
                  </div>
                ) : subjectsError ? (
                  <div className={styles.emptyStateBlock}>{subjectsError}</div>
                ) : (
                  subjects.map((sub) => (
                    <button
                      key={sub.mapelId}
                      type="button"
                      className={styles.subjectCardRow}
                      onClick={() => handleSelectSubject(sub)}
                      style={{ width: '100%', textAlign: 'left' }}
                    >
                      <span className={styles.subjectIconBox}>
                        {getSubjectIcon(sub.mapelId)}
                      </span>
                      <div className={styles.subMetaData}>
                        <h4>{sub.mapelNama}</h4>
                        <p>
                          {sub.babCount} bab · {sub.materiCount} materi
                        </p>
                      </div>
                      <FaChevronRight className={styles.arrowChevronRight} aria-hidden="true" />
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmExitModal
        open={Boolean(exitModal)}
        title={exitModal?.title}
        message={exitModal?.message}
        onConfirm={exitModal?.onConfirm}
        onCancel={() => setExitModal(null)}
      />
    </div>
  );
};

export default ForumPage;
