// client/src/components/ui/RegistrationClosedModal.jsx
// Pop-up informasi saat pendaftaran akun baru sedang dinonaktifkan oleh Admin.

import React, { useEffect } from 'react';
import { FaUserLock, FaRightToBracket, FaClock, FaXmark } from 'react-icons/fa6';
import styles from './RegistrationClosedModal.module.css';

const RegistrationClosedModal = ({ open, onClose, onBackToLogin }) => {
  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby="reg-closed-title"
      onClick={onClose}
    >
      <div className={styles.card} onClick={(e) => e.stopPropagation()}>
        <div className={styles.topAccent} aria-hidden="true" />
        <button
          type="button"
          className={styles.closeBtn}
          onClick={onClose}
          aria-label="Tutup pemberitahuan"
        >
          <FaXmark aria-hidden="true" />
        </button>

        <div className={styles.iconStage} aria-hidden="true">
          <div className={styles.iconOuter} />
          <div className={styles.iconInner}>
            <FaUserLock />
          </div>
        </div>

        <h2 id="reg-closed-title" className={styles.title}>
          Pendaftaran Sementara Ditutup
        </h2>
        <p className={styles.message}>
          Mohon maaf, pembuatan akun baru QuizPride sedang dinonaktifkan sementara oleh Admin. Sudah punya akun sebelumnya? Kamu tetap bisa masuk seperti biasa!
        </p>

        <div className={styles.tipCard}>
          <FaClock className={styles.tipIcon} aria-hidden="true" />
          <span>
            Pantau kembali beberapa saat lagi ketika Admin membuka kembali pendaftaran siswa baru.
          </span>
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => {
              onBackToLogin?.();
              onClose?.();
            }}
          >
            <FaRightToBracket aria-hidden="true" />
            <span>Masuk dengan Akun yang Ada</span>
          </button>
          <button type="button" className={styles.secondaryBtn} onClick={onClose}>
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
};

export default RegistrationClosedModal;
