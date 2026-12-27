// client/src/components/ui/UsernameDisplay.jsx
// Menampilkan username secara normal, atau running text (marquee) jika panjangnya mencapai 15 karakter.

import React from 'react';
import { USERNAME_MAX_LENGTH } from '../../constants/username';
import styles from './UsernameDisplay.module.css';

const UsernameDisplay = ({
  text = '',
  prefix = '',
  className = '',
  maxWidth,
}) => {
  const cleanText = String(text || '').trim();
  const fullText = `${prefix}${cleanText}`;
  const shouldRun = cleanText.length >= USERNAME_MAX_LENGTH;

  if (!shouldRun) {
    return <span className={className}>{fullText}</span>;
  }

  return (
    <span
      className={`${styles.marqueeViewport} ${className}`.trim()}
      style={maxWidth ? { maxWidth } : undefined}
      title={fullText}
      aria-label={fullText}
    >
      <span className={styles.marqueeTrack}>
        <span className={styles.marqueeItem}>{fullText}</span>
        <span
          className={`${styles.marqueeItem} ${styles.marqueeItemDuplicate}`}
          aria-hidden="true"
        >
          {fullText}
        </span>
      </span>
    </span>
  );
};

export default UsernameDisplay;
