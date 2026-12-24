// client/src/components/ui/ChapterList.jsx
// Menampilkan daftar Bab dari Firestore untuk mata pelajaran yang dipilih.

import React from 'react';
import {
  FaArrowLeft,
  FaSpinner,
  FaChevronRight,
  FaBookOpen,
} from 'react-icons/fa6';
import styles from '../../pages/ForumPage.module.css';

const ChapterList = ({
  selectedSubject,
  handleBackFromSubject,
  loadingChapters,
  chapters,
  chaptersError,
  handleSelectChapter,
}) => {
  return (
    <div className={styles.hubContentPanel}>
      <div className={styles.customLevel1Navbar}>
        <button type="button" className={styles.backToHubBtn} onClick={handleBackFromSubject}>
          <FaArrowLeft aria-hidden="true" />
          <span>Kembali</span>
        </button>
        <span className={styles.navbarSubjectTitle}>
          {selectedSubject?.mapelNama || selectedSubject?.name}
        </span>
        <div style={{ width: '74px' }} aria-hidden="true" />
      </div>

      <div className={styles.selectionStandardGrid}>
        <h2 className={styles.sectionHeaderTitle}>Daftar Bab Belajar</h2>

        <div className={styles.chapterBoxStack}>
          {loadingChapters ? (
            <div className={styles.loadingStateBlock}>
              <FaSpinner className={styles.spinnerIconAnim} aria-hidden="true" />
              <p>Memuat daftar bab...</p>
            </div>
          ) : chaptersError ? (
            <div className={styles.emptyStateBlock}>{chaptersError}</div>
          ) : chapters.length > 0 ? (
            chapters.map((bab) => (
              <button
                key={bab.id}
                type="button"
                className={styles.chapterCardRow}
                onClick={() => handleSelectChapter(bab)}
                style={{ width: '100%', textAlign: 'left' }}
              >
                <div className={styles.chapterRowMetaTop}>
                  <span>{String(bab.id || `BAB ${bab.nomor}`).toUpperCase()}</span>
                  <span className={styles.badgeOpenStatus}>
                    <FaBookOpen aria-hidden="true" /> {bab.materiCount ?? 0} materi
                  </span>
                </div>
                <h4>{bab.judul || bab.title}</h4>
                <FaChevronRight className={styles.arrowCardIcon} aria-hidden="true" />
              </button>
            ))
          ) : (
            <div className={styles.emptyStateBlock}>
              Belum ada bab materi untuk mata pelajaran ini.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChapterList;
