// client/src/components/ui/ConfirmExitModal.jsx
// Dialog konfirmasi keluar yang dapat dipakai ulang di menu Belajar, Quiz, dan navigasi utama.

import React, { useEffect } from 'react';
import styles from './ConfirmExitModal.module.css';

const ConfirmExitModal = ({
  open,
  title = 'Keluar dari Halaman?',
  message = 'Apakah Anda yakin ingin keluar sekarang?',
  confirmLabel = 'Ya, Keluar',
  cancelLabel = 'Batal',
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && typeof onCancel === 'function') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className={styles.backdrop} onClick={onCancel} role="presentation">
      <div
        className={styles.card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-exit-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="confirm-exit-title" className={styles.title}>
          {title}
        </h3>
        <p className={styles.message}>{message}</p>
        <div className={styles.actions}>
          <button type="button" className={styles.cancelBtn} onClick={onCancel}>
            {cancelLabel}
          </button>
          <button type="button" className={styles.confirmBtn} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmExitModal;
