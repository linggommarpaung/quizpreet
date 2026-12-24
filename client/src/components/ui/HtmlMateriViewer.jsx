// client/src/components/ui/HtmlMateriViewer.jsx
// Pembaca materi HTML & rumus KaTeX yang aman, rapi, responsif,
// mendukung mode terang/gelap, pengatur ukuran teks, dan navigasi antar materi.

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  FaArrowLeft,
  FaChevronLeft,
  FaChevronRight,
  FaBookOpen,
  FaCircleCheck,
  FaArrowDown,
  FaClipboardList,
} from 'react-icons/fa6';
import RichMathContent from './RichMathContent';
import styles from './HtmlMateriViewer.module.css';

const FONT_STEPS = [14, 15, 16, 17.5, 19, 20.5];
const BOTTOM_THRESHOLD_PX = 48;

const HtmlMateriViewer = ({
  mapelNama,
  mapelId,
  bab,
  materi,
  materiList = [],
  mediaList = [],
  onBack,
  onSelectMateri,
  onStartLatihan,
}) => {
  const [fontIdx, setFontIdx] = useState(2); // default 16px
  const [scrollPct, setScrollPct] = useState(0);
  const [hasReachedBottom, setHasReachedBottom] = useState(false);
  const scrollBodyRef = useRef(null);
  const articleCardRef = useRef(null);

  const latihanCount = useMemo(() => {
    const list = Array.isArray(materi?.latihanSoal) ? materi.latihanSoal : [];
    return list.filter((q) => q && typeof q === 'object' && String(q.question || '').trim()).length;
  }, [materi?.latihanSoal]);

  const currentIdx = materiList.findIndex((item) => item.id === materi?.id);
  const prevMateri = currentIdx > 0 ? materiList[currentIdx - 1] : null;
  const nextMateri = currentIdx >= 0 && currentIdx < materiList.length - 1 ? materiList[currentIdx + 1] : null;

  const evaluateScrollPosition = useCallback(() => {
    const el = scrollBodyRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 24) {
      setScrollPct(100);
      setHasReachedBottom(true);
      return;
    }
    const pct = Math.min(100, Math.max(0, Math.round((el.scrollTop / maxScroll) * 100)));
    setScrollPct(pct);
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - BOTTOM_THRESHOLD_PX) {
      setHasReachedBottom(true);
    }
  }, []);

  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
    setScrollPct(0);
    setHasReachedBottom(false);

    // Evaluasi ulang setelah konten HTML / rumus KaTeX selesai dirender
    const rafId = requestAnimationFrame(() => evaluateScrollPosition());
    const timerId = window.setTimeout(() => evaluateScrollPosition(), 350);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [materi?.id, evaluateScrollPosition]);

  useEffect(() => {
    const articleEl = articleCardRef.current;
    const scrollEl = scrollBodyRef.current;
    if (!scrollEl) return undefined;

    let observer;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => evaluateScrollPosition());
      observer.observe(scrollEl);
      if (articleEl) observer.observe(articleEl);
    }

    const handleResize = () => evaluateScrollPosition();
    window.addEventListener('resize', handleResize);
    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener('resize', handleResize);
    };
  }, [evaluateScrollPosition, fontIdx]);

  const currentOrderLabel = String(
    materi?.index ?? (currentIdx >= 0 ? currentIdx + 1 : 1)
  ).padStart(2, '0');

  return (
    <div className={styles.viewerShell}>
      {/* Sticky Top Reader Bar */}
      <header className={styles.topBar}>
        <button type="button" className={styles.backBtn} onClick={onBack}>
          <FaArrowLeft aria-hidden="true" />
          <span>Daftar Materi</span>
        </button>

        <div className={styles.topBarMeta}>
          <span className={styles.topBarLabel}>
            {mapelId} · {bab?.id ? bab.id.toUpperCase() : `BAB ${bab?.nomor || 1}`}
          </span>
        </div>

        <div className={styles.fontControls} role="group" aria-label="Ukuran teks">
          <button
            type="button"
            className={styles.fontBtn}
            onClick={() => setFontIdx((prev) => Math.max(0, prev - 1))}
            disabled={fontIdx === 0}
            aria-label="Perkecil teks"
            title="Perkecil teks"
          >
            A-
          </button>
          <button
            type="button"
            className={styles.fontBtn}
            onClick={() => setFontIdx((prev) => Math.min(FONT_STEPS.length - 1, prev + 1))}
            disabled={fontIdx === FONT_STEPS.length - 1}
            aria-label="Perbesar teks"
            title="Perbesar teks"
          >
            A+
          </button>
        </div>
      </header>

      {/* Progress bar membaca tipis */}
      <div
        className={styles.readingProgressTrack}
        role="progressbar"
        aria-label="Progres membaca materi"
        aria-valuenow={scrollPct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className={styles.readingProgressFill} style={{ width: `${scrollPct}%` }} />
      </div>

      {/* Scrollable Article Area */}
      <div
        className={styles.scrollBody}
        ref={scrollBodyRef}
        onScroll={evaluateScrollPosition}
      >
        <article className={styles.articleCard} ref={articleCardRef}>
          <div className={styles.articleHeader}>
            <div className={styles.metaLine}>
              <span className={styles.orderTag}>
                <FaBookOpen aria-hidden="true" />
                <span>Materi {currentOrderLabel}</span>
              </span>
              <span className={styles.subjectTag}>
                {mapelNama || mapelId} · {bab?.judul || bab?.id}
              </span>
            </div>
            <h1 className={styles.articleTitle}>{materi?.judul || 'Materi Belajar'}</h1>
          </div>

          <RichMathContent
            content={materi?.konten}
            mediaList={mediaList}
            className={styles.htmlContent}
            style={{ fontSize: `${FONT_STEPS[fontIdx]}px` }}
          />
        </article>

        {/* Tombol Lanjutkan ke Latihan Soal (muncul setelah scroll sampai bawah) */}
        {latihanCount > 0 && onStartLatihan && (
          <div className={styles.latihanPromptWrap}>
            {hasReachedBottom ? (
              <section className={styles.latihanCtaCard} aria-label="Lanjut ke latihan soal">
                <div className={styles.latihanCtaInfo}>
                  <span className={styles.latihanCtaIconBox}>
                    <FaClipboardList aria-hidden="true" />
                  </span>
                  <div className={styles.latihanCtaText}>
                    <span className={styles.latihanCtaBadge}>
                      <FaCircleCheck aria-hidden="true" />
                      <span>Materi selesai dibaca</span>
                    </span>
                    <h2 className={styles.latihanCtaTitle}>Siap Uji Pemahamanmu?</h2>
                    <p className={styles.latihanCtaDesc}>
                      Ada <strong>{latihanCount} soal latihan</strong> beserta pembahasan lengkap untuk materi ini.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className={styles.latihanContinueBtn}
                  onClick={onStartLatihan}
                >
                  <span>Lanjutkan</span>
                  <FaChevronRight aria-hidden="true" />
                </button>
              </section>
            ) : (
              <div className={styles.scrollHintCard}>
                <FaArrowDown className={styles.scrollHintArrow} aria-hidden="true" />
                <span>
                  Scroll sampai bawah ({scrollPct}%) untuk membuka {latihanCount} soal latihan
                </span>
              </div>
            )}
          </div>
        )}

        {/* Bottom Prev / Next Navigation */}
        {(prevMateri || nextMateri) && (
          <nav className={styles.lessonNav} aria-label="Navigasi antar materi">
            {prevMateri ? (
              <button
                type="button"
                className={styles.lessonNavBtn}
                onClick={() => onSelectMateri(prevMateri)}
              >
                <FaChevronLeft className={styles.navArrow} aria-hidden="true" />
                <div className={styles.navText}>
                  <span className={styles.navHint}>Sebelumnya</span>
                  <span className={styles.navTitle}>{prevMateri.judul}</span>
                </div>
              </button>
            ) : (
              <div />
            )}

            {nextMateri && (
              <button
                type="button"
                className={`${styles.lessonNavBtn} ${styles.lessonNavNext}`}
                onClick={() => onSelectMateri(nextMateri)}
              >
                <div className={styles.navTextRight}>
                  <span className={styles.navHint}>Selanjutnya</span>
                  <span className={styles.navTitle}>{nextMateri.judul}</span>
                </div>
                <FaChevronRight className={styles.navArrow} aria-hidden="true" />
              </button>
            )}
          </nav>
        )}
      </div>
    </div>
  );
};

export default HtmlMateriViewer;
