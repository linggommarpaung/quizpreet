// client/src/components/ui/ShareResultModal.jsx
// Modal pratinjau gambar kartu hasil PNG (tanpa teks caption di web).
// WhatsApp mencoba berbagi foto sekaligus caption via Web Share API saat didukung,
// dan tombol Bagikan Lainnya menyertakan caption bila didukung atau gambar saja bila tidak.

import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FaXmark, FaShareNodes, FaWhatsapp, FaDownload } from 'react-icons/fa6';
import {
  buildShareCaption,
  buildWhatsAppShareUrl,
  generateResultCardBlob,
  downloadBlob,
  pickRandomQuote,
} from '../../utils/shareResultCard';
import styles from './ShareResultModal.module.css';

const ShareResultModal = ({ open, onClose, payload }) => {
  const [imageBlob, setImageBlob] = useState(null);
  const [filename, setFilename] = useState('quizpride-hasil.png');
  const [previewUrl, setPreviewUrl] = useState('');
  const [generating, setGenerating] = useState(false);

  const caption = payload ? buildShareCaption(payload) : '';
  const waHref = buildWhatsAppShareUrl(caption);
  const shareTitle =
    payload?.type === 'materi' ? 'Materi Selesai - QuizPride' : 'Hasil Quiz - QuizPride';

  useEffect(() => {
    if (!open || !payload) return undefined;
    let cancelled = false;
    let objectUrl = '';
    const quote = pickRandomQuote();

    setGenerating(true);
    generateResultCardBlob({ ...payload, quote })
      .then(({ blob, filename: generatedName }) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setImageBlob(blob);
        setFilename(generatedName);
        setPreviewUrl(objectUrl);
      })
      .catch((err) => {
        console.error('Gagal membuat kartu share:', err);
        if (!cancelled) toast.error('Gagal membuat gambar hasil.');
      })
      .finally(() => {
        if (!cancelled) setGenerating(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, payload]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && typeof onClose === 'function') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !payload) return null;

  const canShareImageFile = () => {
    if (!imageBlob || typeof navigator === 'undefined' || !navigator.share) return false;
    try {
      const file = new File([imageBlob], filename, { type: 'image/png' });
      return Boolean(navigator.canShare && navigator.canShare({ files: [file] }));
    } catch {
      return false;
    }
  };

  const handleDownload = () => {
    if (!imageBlob) return;
    downloadBlob(imageBlob, filename);
    toast.success('Gambar hasil tersimpan!');
  };

  const handleShareOther = async () => {
    if (!imageBlob) return;
    if (canShareImageFile()) {
      const file = new File([imageBlob], filename, { type: 'image/png' });
      try {
        await navigator.share({
          title: shareTitle,
          text: caption,
          files: [file],
        });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
        // Jika target/browser menolak kombinasi file + text, bagikan gambar saja
        try {
          await navigator.share({
            title: shareTitle,
            files: [file],
          });
          return;
        } catch (imgErr) {
          if (imgErr?.name === 'AbortError') return;
        }
      }
    }
    downloadBlob(imageBlob, filename);
    toast.success('Gambar hasil disimpan!');
  };

  const handleWhatsAppClick = async (e) => {
    if (!imageBlob) return;
    // Pada perangkat yang mendukung berbagi file + teks (Android/iOS), kirim foto sekaligus caption
    if (canShareImageFile()) {
      e.preventDefault();
      const file = new File([imageBlob], filename, { type: 'image/png' });
      try {
        await navigator.share({
          title: shareTitle,
          text: caption,
          files: [file],
        });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
        try {
          await navigator.share({
            title: shareTitle,
            files: [file],
          });
          return;
        } catch (imgErr) {
          if (imgErr?.name === 'AbortError') return;
        }
      }
      // Fallback jika native share gagal setelah preventDefault
      downloadBlob(imageBlob, filename);
      toast.success('Gambar disimpan — lampirkan di WhatsApp.');
      return;
    }

    // Fallback desktop: simpan PNG & biarkan tautan <a> WhatsApp membuka tab dengan caption otomatis
    downloadBlob(imageBlob, filename);
    toast.success('Gambar disimpan — lampirkan di WhatsApp bersama caption!');
  };

  return (
    <div className={styles.backdrop} onClick={onClose} role="presentation">
      <div
        className={styles.card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-result-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.header}>
          <h3 id="share-result-title" className={styles.title}>
            Bagikan Hasilmu
          </h3>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Tutup jendela bagikan"
          >
            <FaXmark aria-hidden="true" />
          </button>
        </div>

        <div className={styles.previewWrap}>
          {previewUrl && !generating ? (
            <img src={previewUrl} alt="Pratinjau kartu hasil QuizPride" className={styles.previewImg} />
          ) : (
            <span className={styles.loadingText}>Menyiapkan kartu gambar...</span>
          )}
        </div>

        <div className={styles.actionsGrid}>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.whatsappBtn}
            onClick={handleWhatsAppClick}
            aria-disabled={generating || !imageBlob}
          >
            <FaWhatsapp aria-hidden="true" />
            <span>WhatsApp</span>
          </a>

          <div className={styles.secondaryRow}>
            <button
              type="button"
              className={styles.nativeShareBtn}
              onClick={handleShareOther}
              disabled={generating || !imageBlob}
            >
              <FaShareNodes aria-hidden="true" />
              <span>Bagikan</span>
            </button>

            <button
              type="button"
              className={styles.secondaryRowBtn}
              onClick={handleDownload}
              disabled={generating || !imageBlob}
            >
              <FaDownload aria-hidden="true" />
              <span>Simpan PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ShareResultModal;
