// client/src/components/ui/MateriInBabList.jsx
// Menampilkan daftar materi di dalam sebuah Bab dari Firestore, diurutkan berdasarkan index.

import React from 'react';
import {
  FaArrowLeft,
  FaSpinner,
  FaChevronRight,
  FaFileLines,
} from 'react-icons/fa6';
import styles from '../../pages/ForumPage.module.css';

const MateriInBabList = ({
  selectedSubject,
  selectedBab,
  loadingMateri,
  materiError,
  materiList,
  onBack,
  onSelectMateri,
}) => {
  return (
    <div className={styles.hubContentPanel}>
      <div className={styles.customLevel1Navbar}>
        <button type="button" className={styles.backToHubBtn} onClick={onBack}>
          <FaArrowLeft aria-hidden="true" />
          <span>Daftar Bab</span>
        </button>
        <span className={styles.navbarSubjectTitle}>
          {selectedSubject?.mapelId} · {String(selectedBab?.id || '').toUpperCase()}
        </span>
        <div style={{ width: '74px' }} aria-hidden="true" />
      </div>

      <div className={styles.selectionStandardGrid}>
        <h2 className={styles.sectionHeaderTitle}>
          {selectedBab?.judul || selectedBab?.id}
        </h2>

        <div className={styles.chapterBoxStack}>
          {loadingMateri ? (
            <div className={styles.loadingStateBlock}>
              <FaSpinner className={styles.spinnerIconAnim} aria-hidden="true" />
              <p>Memuat daftar materi...</p>
            </div>
          ) : materiError ? (
            <div className={styles.emptyStateBlock}>{materiError}</div>
          ) : materiList.length > 0 ? (
            materiList.map((item, idx) => {
              const orderLabel = String(item.index ?? idx + 1).padStart(2, '0');
              return (
                <button
                  key={item.id}
                  type="button"
                  className={styles.subjectCardRow}
                  onClick={() => onSelectMateri(item)}
                  style={{ width: '100%', textAlign: 'left' }}
                >
                  <span className={styles.subjectIconBox} style={{ fontSize: '0.92rem', fontWeight: 800 }}>
                    {orderLabel}
                  </span>
                  <div className={styles.subMetaData}>
                    <h4>{item.judul || 'Materi tanpa judul'}</h4>
                    <p style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                      <FaFileLines aria-hidden="true" style={{ fontSize: '0.72rem' }} />
                      <span>
                        {Array.isArray(item.latihanSoal) && item.latihanSoal.length > 0
                          ? `Materi · ${item.latihanSoal.length} soal latihan`
                          : 'Klik untuk membaca materi'}
                      </span>
                    </p>
                  </div>
                  <FaChevronRight className={styles.arrowChevronRight} aria-hidden="true" />
                </button>
              );
            })
          ) : (
            <div className={styles.emptyStateBlock}>
              Belum ada materi aktif di dalam bab ini.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MateriInBabList;
