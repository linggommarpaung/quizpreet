// client/src/components/ui/HtmlMateriViewer.jsx
// Pembaca materi HTML & rumus KaTeX yang aman, rapi, responsif,
// mendukung mode terang/gelap, pengatur ukuran teks, dan navigasi antar materi.

import React, { useState, useEffect, useRef } from 'react';
import {
  FaArrowLeft,
  FaChevronLeft,
  FaChevronRight,
  FaBookOpen,
} from 'react-icons/fa6';
import RichMathContent from './RichMathContent';
import styles from './HtmlMateriViewer.module.css';

const FONT_STEPS = [14, 15, 16, 17.5, 19, 20.5];

const HtmlMateriViewer = ({
  mapelNama,
  mapelId,
  bab,
  materi,
  materiList = [],
  mediaList = [],
  onBack,
  onSelectMateri,
}) => {
  const [fontIdx, setFontIdx] = useState(2); // default 16px
  const scrollBodyRef = useRef(null);

  const currentIdx = materiList.findIndex((item) => item.id === materi?.id);
  const prevMateri = currentIdx > 0 ? materiList[currentIdx - 1] : null;
  const nextMateri = currentIdx >= 0 && currentIdx < materiList.length - 1 ? materiList[currentIdx + 1] : null;

  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [materi?.id]);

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

      {/* Scrollable Article Area */}
      <div className={styles.scrollBody} ref={scrollBodyRef}>
        <article className={styles.articleCard}>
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
