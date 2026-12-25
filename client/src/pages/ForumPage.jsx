// client/src/pages/ForumPage.jsx
// Hub Materi & Chat Global untuk pengguna.
// Tab Materi terhubung langsung ke Firestore: materi/{mapelId}/{babId}/{uid}
// dan menampilkan isi konten HTML secara aman serta rapi melalui HtmlMateriViewer.

import React, { useState, useEffect, useRef } from 'react';
import { useOutletContext, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import SubNavForum from '../components/SubNavForum';
import ChapterList from '../components/ui/ChapterList';
import MateriInBabList from '../components/ui/MateriInBabList';
import HtmlMateriViewer from '../components/ui/HtmlMateriViewer';
import MateriLatihanPage from '../components/ui/MateriLatihanPage';
import ChatDashboardSection from '../components/ui/ChatDashboardSection';
import {
  getDummyGlobalChats,
  addDummyGlobalChat,
} from '../data/dummyData';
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
  const outletContext = useOutletContext() || {};
  const { setHideBottomNav } = outletContext;
  const location = useLocation();
  const navigate = useNavigate();
  const { onlineUserIds } = useSocket();
  const { currentUser } = useAuth();

  const [activeTab, setActiveTab] = useState(() =>
    location.state?.openTab === 'chat' ? 'chat' : 'materi'
  );
  const [initialChatUserId, setInitialChatUserId] = useState(
    () => location.state?.openChatUserId || null
  );
  // 0 = Daftar Mapel, 1 = Daftar Bab, 2 = Daftar Materi di Bab, 3 = Baca Materi HTML, 4 = Latihan Soal
  const [viewLevel, setViewLevel] = useState(0);

  // Sinkronkan state navigasi masuk (mis. kembali dari halaman Profil atau tombol Chat di Leaderboard)
  useEffect(() => {
    const incomingTab = location.state?.openTab;
    const incomingChatUid = location.state?.openChatUserId;
    if (incomingTab === 'chat') {
      setActiveTab('chat');
      setViewLevel(0);
    }
    if (incomingChatUid) {
      setInitialChatUserId(incomingChatUid);
    }
    if (incomingTab || incomingChatUid) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate]);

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

  // State Chat Global (tetap dummy lokal sesuai konfigurasi sebelumnya)
  const [chatMessages, setChatMessages] = useState([]);
  const [inputChat, setInputChat] = useState('');
  const chatEndRef = useRef(null);

  // Muat daftar mapel beserta jumlah bab & materi aktif dari Firestore
  useEffect(() => {
    let active = true;
    const loadSubjects = async () => {
      setLoadingSubjects(true);
      setSubjectsError('');
      try {
        const list = await fetchMapelWithCountsForUser();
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
  }, []);

  // Muat daftar chat global sementara saat tab chat aktif
  useEffect(() => {
    if (activeTab !== 'chat') return;
    setChatMessages(getDummyGlobalChats());
  }, [activeTab]);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, activeTab]);

  const handleTabChange = (nextTab) => {
    setActiveTab(nextTab);
  };

  useEffect(() => {
    if (!setHideBottomNav) return undefined;
    setHideBottomNav(activeTab === 'chat');
    return () => setHideBottomNav(false);
  }, [activeTab, setHideBottomNav]);

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!inputChat.trim()) return;

    if (!currentUser?.uid) {
      toast.error('Kamu harus login terlebih dahulu untuk mengirim pesan!');
      return;
    }

    const msgData = {
      text: inputChat.trim(),
      uid: currentUser.uid,
      username: currentUser?.username || currentUser?.name || 'user',
    };

    setInputChat('');
    addDummyGlobalChat(msgData);
    setChatMessages(getDummyGlobalChats());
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
      const list = await fetchBabListWithMateriCount(sub.mapelId);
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
        fetchActiveMateriInBab(selectedSubject.mapelId, bab.id),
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
    setViewLevel(2);
    setSelectedMateri(null);
  };

  return (
    <div
      className={`${styles.forumWrapperPage} ${viewLevel >= 1 ? styles.fullscreenOverlayMode : ''}`}
    >
      {/* LEVEL 0: SUB NAVIGASI */}
      {viewLevel === 0 && (
        <div style={{ width: '100%', flexShrink: 0 }}>
          <SubNavForum activeTab={activeTab} setActiveTab={handleTabChange} />
        </div>
      )}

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
            onBackToMateri={() => setViewLevel(3)}
            onSelectNextMateri={handleSelectMateri}
          />
        );
      })()}

      {/* LEVEL 0: PANEL UTAMA (DAFTAR MAPEL / CHAT GLOBAL) */}
      {viewLevel === 0 && (
        <div className={styles.hubContentPanel}>
          {activeTab === 'materi' && (
            <div className={styles.materiInnerLayout}>
              <div className={styles.selectionStandardGrid}>
                <h3 className={styles.sectionHeaderTitle}>Mata Pelajaran Materi</h3>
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
          )}

          {activeTab === 'chat' && (
            <ChatDashboardSection
              currentUser={currentUser}
              chatMessages={chatMessages}
              inputChat={inputChat}
              setInputChat={setInputChat}
              chatEndRef={chatEndRef}
              handleSendChat={handleSendChat}
              onlineUserIds={onlineUserIds}
              initialChatUserId={initialChatUserId}
              onConsumeInitialChatUser={() => setInitialChatUserId(null)}
            />
          )}
        </div>
      )}
    </div>
  );
};

export default ForumPage;
