// client/src/components/ui/CustomAnswerInput.jsx
// Input jawaban custom untuk duel 1v1 — TANPA keyboard bawaan HP.
// Otomatis memilih Numpad (angka), Keyboard QWERTY (huruf), atau Pilihan (A/B/C/D)
// untuk soal pilihan ganda berteks panjang / berformat HTML/LaTeX.

import React, { useState, useEffect, useCallback } from 'react';
import { FaDeleteLeft, FaPaperPlane } from 'react-icons/fa6';
import RichMathContent from './RichMathContent';
import styles from './CustomAnswerInput.module.css';

const NUMPAD_KEYS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['-', '0', '.'],
];

const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const CustomAnswerInput = ({
  inputType = 'keyboard', // 'numpad' | 'keyboard' | 'choice'
  options = [],
  disabled = false,
  maxLength = 20,
  onSubmit,
}) => {
  const [value, setValue] = useState('');

  const handleAppend = useCallback(
    (char) => {
      if (disabled) return;
      setValue((prev) => {
        if (prev.length >= maxLength) return prev;
        if (char === ' ' && (prev.length === 0 || prev.endsWith(' '))) return prev;
        if (char === '-' && inputType === 'numpad' && prev.length > 0) return prev;
        if (char === '.' && inputType === 'numpad' && prev.includes('.')) return prev;
        if (char === '/' && inputType === 'numpad' && (prev.length === 0 || prev.includes('/'))) {
          return prev;
        }
        return prev + char;
      });
    },
    [disabled, maxLength, inputType]
  );

  const handleBackspace = useCallback(() => {
    if (disabled) return;
    setValue((prev) => prev.slice(0, -1));
  }, [disabled]);

  const handleClear = useCallback(() => {
    if (disabled) return;
    setValue('');
  }, [disabled]);

  const handleSubmit = useCallback(() => {
    if (disabled) return;
    const trimmed = value.trim();
    if (!trimmed) return;
    onSubmit?.(trimmed);
  }, [disabled, value, onSubmit]);

  // Dukungan keyboard fisik di laptop/desktop (tidak memicu keyboard virtual HP)
  useEffect(() => {
    if (disabled || inputType === 'choice') return undefined;
    const onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
        return;
      }
      if (inputType === 'numpad') {
        if (/^[0-9.\-/]$/.test(e.key)) {
          e.preventDefault();
          handleAppend(e.key);
        }
      } else if (e.key === ' ') {
        e.preventDefault();
        handleAppend(' ');
      } else if (/^[a-zA-Z0-9-]$/.test(e.key)) {
        e.preventDefault();
        handleAppend(e.key.toUpperCase());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disabled, inputType, handleAppend, handleBackspace, handleSubmit]);

  if (inputType === 'choice' && options.length > 0) {
    return (
      <div className={styles.choiceGrid} role="group" aria-label="Pilihan jawaban duel">
        {options.map((opt, idx) => (
          <button
            key={`${idx}-${opt.slice(0, 12)}`}
            type="button"
            className={styles.choiceBtn}
            disabled={disabled}
            onClick={() => onSubmit?.(String(idx))}
          >
            <span className={styles.choiceLetter}>{OPTION_LETTERS[idx] || idx + 1}</span>
            <span className={styles.choiceContent}>
              <RichMathContent content={opt} />
            </span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className={styles.wrapper} aria-label="Input jawaban kustom">
      {/* Display Box — bukan <input>, sehingga keyboard HP tidak pernah muncul */}
      <div className={styles.displayBox}>
        <span className={value ? styles.displayValue : styles.displayPlaceholder}>
          {value || (inputType === 'numpad' ? 'Ketik angka jawaban...' : 'Ketik jawaban...')}
        </span>
        {!disabled && <span className={styles.caret} aria-hidden="true" />}
        {value && !disabled && (
          <button
            type="button"
            className={styles.clearInlineBtn}
            onClick={handleClear}
            aria-label="Bersihkan jawaban"
          >
            Hapus
          </button>
        )}
      </div>

      {inputType === 'numpad' ? (
        <div className={styles.numpadGrid}>
          {NUMPAD_KEYS.map((row, rIdx) => (
            <div key={rIdx} className={styles.numpadRow}>
              {row.map((key) => (
                <button
                  key={key}
                  type="button"
                  className={styles.numKey}
                  disabled={disabled}
                  onClick={() => handleAppend(key)}
                >
                  {key}
                </button>
              ))}
            </div>
          ))}
          <div className={styles.numpadActionsRow}>
            <button
              type="button"
              className={`${styles.numKey} ${styles.keyMuted}`}
              disabled={disabled}
              onClick={() => handleAppend('/')}
              aria-label="Garis miring pecahan"
            >
              /
            </button>
            <button
              type="button"
              className={`${styles.numKey} ${styles.keyDanger}`}
              disabled={disabled || !value}
              onClick={handleBackspace}
              aria-label="Hapus satu karakter"
            >
              <FaDeleteLeft aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`${styles.numKey} ${styles.keySubmit}`}
              disabled={disabled || !value.trim()}
              onClick={handleSubmit}
            >
              <FaPaperPlane aria-hidden="true" />
              <span>Kirim</span>
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.keyboardGrid}>
          {KEYBOARD_ROWS.map((row, rIdx) => (
            <div
              key={rIdx}
              className={`${styles.kbRow} ${rIdx === 1 ? styles.kbRowIndent : ''}`}
            >
              {row.map((key) => (
                <button
                  key={key}
                  type="button"
                  className={styles.kbKey}
                  disabled={disabled}
                  onClick={() => handleAppend(key)}
                >
                  {key}
                </button>
              ))}
              {rIdx === 2 && (
                <button
                  type="button"
                  className={`${styles.kbKey} ${styles.kbBackspace}`}
                  disabled={disabled || !value}
                  onClick={handleBackspace}
                  aria-label="Hapus satu huruf"
                >
                  <FaDeleteLeft aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
          <div className={styles.kbBottomRow}>
            <button
              type="button"
              className={styles.kbSpace}
              disabled={disabled}
              onClick={() => handleAppend(' ')}
            >
              Spasi
            </button>
            <button
              type="button"
              className={styles.kbSubmit}
              disabled={disabled || !value.trim()}
              onClick={handleSubmit}
            >
              <FaPaperPlane aria-hidden="true" />
              <span>Kirim</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default CustomAnswerInput;
