// client/src/components/ui/MaintenanceScreen.jsx
// Layar pengunci pemeliharaan bertema belajar & kuis serta banner penanda khusus Admin.

import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FaBookOpenReader,
  FaScrewdriverWrench,
  FaArrowsRotate,
  FaRightFromBracket,
  FaShieldHalved,
  FaClock,
  FaCircleCheck,
  FaTriangleExclamation,
} from 'react-icons/fa6';
import { useAuth } from '../../contexts/AuthContext';
import styles from './MaintenanceScreen.module.css';

export const MaintenanceBanner = ({ showManageButton = false }) => {
  const navigate = useNavigate();

  return (
    <div className={styles.adminBanner} role="status" aria-live="polite">
      <div className={styles.adminBannerLeft}>
        <span className={styles.adminBannerDot} aria-hidden="true" />
        <FaTriangleExclamation
          style={{ color: '#d97706', flexShrink: 0 }}
          aria-hidden="true"
        />
        <span className={styles.adminBannerText}>
          Mode Maintenance Aktif — halaman pengguna sedang dikunci.
        </span>
      </div>
      {showManageButton && (
        <button
          type="button"
          className={styles.adminBannerBtn}
          onClick={() => navigate('/admin')}
        >
          Kelola
        </button>
      )}
    </div>
  );
};

const MaintenanceScreen = () => {
  const { currentUser, signOut } = useAuth() || {};

  const handleRefresh = () => {
    window.location.reload();
  };

  return (
    <div className={styles.screen} role="alert" aria-live="assertive">
      <div className={styles.glowOne} aria-hidden="true" />
      <div className={styles.glowTwo} aria-hidden="true" />

      <div className={styles.card}>
        <div className={styles.iconStage} aria-hidden="true">
          <div className={styles.iconHalo} />
          <FaBookOpenReader className={styles.iconPrimary} />
          <span className={styles.iconCorner}>
            <FaScrewdriverWrench />
          </span>
        </div>

        <h1 className={styles.title}>Ruang Belajar Sedang Pemeliharaan</h1>
        <p className={styles.description}>
          Kami sedang menyempurnakan materi, bank soal, dan performa kuis QuizPride agar belajarmu makin nyaman. Silakan istirahat sebentar lalu cek kembali ya!
        </p>

        <div className={styles.infoBox}>
          <div className={styles.infoItem}>
            <FaCircleCheck className={styles.infoIcon} aria-hidden="true" />
            <span>Akun, skor, koin, dan progres belajarmu tetap aman tersimpan.</span>
          </div>
          <div className={styles.infoItem}>
            <FaClock className={styles.infoIcon} aria-hidden="true" />
            <span>Akses akan dibuka otomatis segera setelah pemeliharaan selesai.</span>
          </div>
        </div>

        <div className={styles.actions}>
          <button type="button" className={styles.primaryBtn} onClick={handleRefresh}>
            <FaArrowsRotate aria-hidden="true" />
            <span>Cek Status Sekarang</span>
          </button>

          {currentUser && (
            <button type="button" className={styles.secondaryBtn} onClick={signOut}>
              <FaRightFromBracket aria-hidden="true" />
              <span>Keluar dari Akun</span>
            </button>
          )}
        </div>

        {!currentUser && (
          <Link to="/auth" className={styles.adminLink}>
            <FaShieldHalved aria-hidden="true" />
            <span>Masuk sebagai Admin</span>
          </Link>
        )}
      </div>
    </div>
  );
};

export default MaintenanceScreen;
