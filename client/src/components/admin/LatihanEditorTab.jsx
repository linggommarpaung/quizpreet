// client/src/components/admin/LatihanEditorTab.jsx
// Tab manajemen latihan soal di dalam editor materi admin.
// Mendukung input manual & import/export JSON dengan skema:
// [{ id, question, options: string[], answer: number, explanation }]
// Mendukung HTML (<br> untuk baris baru), KaTeX, dan placeholder media {nama_media}.

import React, { useState, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  FaPlus,
  FaTrashCan,
  FaArrowUp,
  FaArrowDown,
  FaFileImport,
  FaCopy,
  FaDownload,
  FaEye,
  FaPenToSquare,
  FaPhotoFilm,
  FaListCheck,
  FaCode,
} from 'react-icons/fa6';
import RichMathContent from '../ui/RichMathContent';
import styles from './LatihanEditorTab.module.css';

const SAMPLE_JSON_PLACEHOLDER = `[
  {
    "id": "q1",
    "question": "Perhatikan grafik berikut:<br>{nama_media}<br>Berapakah nilai dari $x^2 - 5x + 6 = 0$?",
    "options": [
      "A. x = -3 atau x = -2",
      "B. x = 3 atau x = 2",
      "C. x = -6 atau x = -1",
      "D. x = 6 atau x = 1"
    ],
    "answer": 1,
    "explanation": "Faktorkan menjadi $(x - 2)(x - 3) = 0$, sehingga $x = 2$ atau $x = 3$."
  }
]`;

const makeEmptyQuestion = (num) => ({
  id: `q${num}`,
  question: '',
  options: ['A. ', 'B. ', 'C. ', 'D. '],
  answer: 0,
  explanation: '',
});

const validateAndParseJson = (rawText) => {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Format JSON tidak valid. Periksa tanda kurung, koma, atau tanda kutip.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('JSON harus berupa array soal, diawali "[" dan diakhiri "]".');
  }

  if (parsed.length === 0) {
    throw new Error('Array JSON masih kosong.');
  }

  return parsed.map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`Item ke-${idx + 1} bukan objek JSON yang valid.`);
    }

    const question = String(item.question ?? '').trim();
    if (!question) {
      throw new Error(`Soal ke-${idx + 1} wajib memiliki field "question".`);
    }

    if (!Array.isArray(item.options) || item.options.length < 2) {
      throw new Error(`Soal ke-${idx + 1} wajib memiliki array "options" minimal 2 pilihan.`);
    }

    const options = item.options.map((opt) => String(opt ?? '').trim());
    if (options.some((opt) => !opt)) {
      throw new Error(`Soal ke-${idx + 1} memiliki pilihan jawaban kosong.`);
    }

    const rawAnswer = Number(item.answer);
    if (!Number.isInteger(rawAnswer) || rawAnswer < 0 || rawAnswer >= options.length) {
      throw new Error(
        `Soal ke-${idx + 1} memiliki "answer" (${item.answer}) di luar rentang index 0 sampai ${options.length - 1}.`
      );
    }

    return {
      id: String(item.id || `q${idx + 1}`).trim(),
      question,
      options,
      answer: rawAnswer,
      explanation: String(item.explanation ?? '').trim(),
    };
  });
};

const LatihanEditorTab = ({
  latihanSoal = [],
  onChange,
  mediaList = [],
  disabled = false,
}) => {
  const [subMode, setSubMode] = useState('manual'); // 'manual' | 'json'
  const [jsonInput, setJsonInput] = useState('');
  const [jsonError, setJsonError] = useState('');
  const [previewMap, setPreviewMap] = useState({});
  const questionRefs = useRef({});
  const explanationRefs = useRef({});
  const fileInputRef = useRef(null);

  const insertAtCursor = (idx, field, token) => {
    const refMap = field === 'question' ? questionRefs : explanationRefs;
    const el = refMap.current[idx];
    const current = latihanSoal[idx]?.[field] || '';

    if (!el) {
      const next = latihanSoal.map((item, i) =>
        i === idx ? { ...item, [field]: `${current}${token}` } : item
      );
      onChange(next);
      return;
    }

    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const updated = `${current.slice(0, start)}${token}${current.slice(end)}`;
    const next = latihanSoal.map((item, i) =>
      i === idx ? { ...item, [field]: updated } : item
    );
    onChange(next);

    requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleAddQuestion = () => {
    const nextNum = latihanSoal.length + 1;
    onChange([...latihanSoal, makeEmptyQuestion(nextNum)]);
    setSubMode('manual');
  };

  const handleUpdateField = (idx, field, value) => {
    const next = latihanSoal.map((item, i) =>
      i === idx ? { ...item, [field]: value } : item
    );
    onChange(next);
  };

  const handleUpdateOption = (qIdx, optIdx, value) => {
    const next = latihanSoal.map((item, i) => {
      if (i !== qIdx) return item;
      const nextOptions = item.options.map((opt, oi) => (oi === optIdx ? value : opt));
      return { ...item, options: nextOptions };
    });
    onChange(next);
  };

  const handleAddOption = (qIdx) => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const next = latihanSoal.map((item, i) => {
      if (i !== qIdx) return item;
      const label = letters[item.options.length] || `${item.options.length + 1}`;
      return { ...item, options: [...item.options, `${label}. `] };
    });
    onChange(next);
  };

  const handleRemoveOption = (qIdx, optIdx) => {
    const next = latihanSoal.map((item, i) => {
      if (i !== qIdx || item.options.length <= 2) return item;
      const nextOptions = item.options.filter((_, oi) => oi !== optIdx);
      let nextAnswer = Number(item.answer) || 0;
      if (optIdx === nextAnswer) nextAnswer = 0;
      else if (optIdx < nextAnswer) nextAnswer -= 1;
      return { ...item, options: nextOptions, answer: nextAnswer };
    });
    onChange(next);
  };

  const handleMoveQuestion = (idx, dir) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= latihanSoal.length) return;
    const next = [...latihanSoal];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    onChange(next);
  };

  const handleDeleteQuestion = (idx) => {
    const next = latihanSoal.filter((_, i) => i !== idx);
    onChange(next);
    setPreviewMap((prev) => {
      const copy = { ...prev };
      delete copy[idx];
      return copy;
    });
  };

  const handleJsonFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      setJsonInput(text);
      setJsonError('');
      try {
        validateAndParseJson(text);
        toast.success(`File "${file.name}" siap diimpor. Klik Ganti atau Tambahkan.`);
      } catch (err) {
        setJsonError(err.message);
      }
    };
    reader.onerror = () => {
      setJsonError('Gagal membaca file JSON.');
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleApplyJson = (mode) => {
    setJsonError('');
    try {
      const parsed = validateAndParseJson(jsonInput);
      if (mode === 'replace') {
        onChange(parsed);
        toast.success(`${parsed.length} soal latihan berhasil dimuat (mengganti daftar lama).`);
      } else {
        const existingIds = new Set(latihanSoal.map((q) => String(q.id || '')));
        let counter = latihanSoal.length + 1;
        const normalizedAppend = parsed.map((q) => {
          let nextId = q.id;
          while (!nextId || existingIds.has(nextId)) {
            nextId = `q${counter}`;
            counter += 1;
          }
          existingIds.add(nextId);
          return { ...q, id: nextId };
        });
        onChange([...latihanSoal, ...normalizedAppend]);
        toast.success(`${parsed.length} soal latihan berhasil ditambahkan.`);
      }
      setJsonInput('');
      setSubMode('manual');
    } catch (err) {
      setJsonError(err.message);
    }
  };

  const handleCopyJson = async () => {
    const serialized = JSON.stringify(latihanSoal, null, 2);
    try {
      await navigator.clipboard.writeText(serialized);
      toast.success('JSON latihan soal berhasil disalin.');
    } catch {
      toast.error('Tidak dapat menyalin otomatis. Gunakan tombol Download JSON.');
    }
  };

  const handleDownloadJson = () => {
    const serialized = JSON.stringify(latihanSoal, null, 2);
    const blob = new Blob([serialized], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'latihanSoal.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={styles.wrapper}>
      {/* Bar Atas Tab Latihan */}
      <div className={styles.topBar}>
        <div className={styles.modeGroup} role="tablist" aria-label="Mode input latihan soal">
          <button
            type="button"
            role="tab"
            aria-selected={subMode === 'manual'}
            className={`${styles.modeBtn} ${subMode === 'manual' ? styles.modeBtnActive : ''}`}
            onClick={() => setSubMode('manual')}
          >
            <FaListCheck aria-hidden="true" />
            <span>Manual ({latihanSoal.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subMode === 'json'}
            className={`${styles.modeBtn} ${subMode === 'json' ? styles.modeBtnActive : ''}`}
            onClick={() => setSubMode('json')}
          >
            <FaCode aria-hidden="true" />
            <span>Import JSON</span>
          </button>
        </div>

        <div className={styles.topActions}>
          {latihanSoal.length > 0 && (
            <>
              <button
                type="button"
                className={styles.actionBtn}
                onClick={handleCopyJson}
                disabled={disabled}
                title="Salin JSON latihan soal"
              >
                <FaCopy aria-hidden="true" />
                <span>Salin</span>
              </button>
              <button
                type="button"
                className={styles.actionBtn}
                onClick={handleDownloadJson}
                disabled={disabled}
                title="Download file latihanSoal.json"
              >
                <FaDownload aria-hidden="true" />
                <span>JSON</span>
              </button>
            </>
          )}
          <button
            type="button"
            className={styles.addBtn}
            onClick={handleAddQuestion}
            disabled={disabled}
          >
            <FaPlus aria-hidden="true" />
            <span>Tambah Soal</span>
          </button>
        </div>
      </div>

      {/* Petunjuk Tag HTML Enter & Media */}
      <div className={styles.hintBar}>
        Gunakan tag <code>{'<br>'}</code> untuk baris baru (enter) agar gambar atau media berada di bawah soal, misalnya: <code>{'Perhatikan gambar:<br>{nama_media}'}</code>. Rumus KaTeX juga didukung dengan <code>$...$</code> atau <code>$$...$$</code>.
      </div>

      {/* MODE IMPORT JSON */}
      {subMode === 'json' && (
        <div className={styles.jsonPanel}>
          <div className={styles.jsonUploadRow}>
            <label htmlFor="latihan-json-file" className={styles.uploadLabel}>
              <FaFileImport aria-hidden="true" />
              <span>Pilih File .json</span>
            </label>
            <input
              ref={fileInputRef}
              id="latihan-json-file"
              type="file"
              accept=".json,application/json"
              className={styles.hiddenFile}
              onChange={handleJsonFileUpload}
              disabled={disabled}
            />
            <span className={styles.jsonMeta}>
              Atau tempel array JSON langsung di kolom bawah. Nilai <code>answer</code> adalah index opsi (<code>0</code> = opsi pertama, <code>1</code> = kedua, dst.).
            </span>
          </div>

          {jsonError && <div className={styles.errorBox}>{jsonError}</div>}

          <textarea
            className={styles.jsonTextarea}
            placeholder={SAMPLE_JSON_PLACEHOLDER}
            value={jsonInput}
            onChange={(e) => {
              setJsonInput(e.target.value);
              if (jsonError) setJsonError('');
            }}
            disabled={disabled}
          />

          <div className={styles.jsonActions}>
            <button
              type="button"
              className={styles.actionBtn}
              onClick={() => setJsonInput(SAMPLE_JSON_PLACEHOLDER)}
              disabled={disabled}
            >
              Isi Contoh
            </button>
            <button
              type="button"
              className={styles.actionBtn}
              onClick={() => handleApplyJson('append')}
              disabled={disabled || !jsonInput.trim()}
            >
              Tambahkan ke Daftar
            </button>
            <button
              type="button"
              className={styles.addBtn}
              onClick={() => handleApplyJson('replace')}
              disabled={disabled || !jsonInput.trim()}
            >
              Ganti Semua Soal
            </button>
          </div>
        </div>
      )}

      {/* MODE MANUAL */}
      {subMode === 'manual' && (
        latihanSoal.length === 0 ? (
          <div className={styles.emptyBox}>
            <p>Belum ada latihan soal untuk materi ini.</p>
            <div className={styles.emptyActions}>
              <button
                type="button"
                className={styles.addBtn}
                onClick={handleAddQuestion}
                disabled={disabled}
              >
                <FaPlus aria-hidden="true" />
                <span>Tambah Soal Manual</span>
              </button>
              <button
                type="button"
                className={styles.actionBtn}
                onClick={() => setSubMode('json')}
                disabled={disabled}
              >
                <FaFileImport aria-hidden="true" />
                <span>Upload / Tempel JSON</span>
              </button>
            </div>
          </div>
        ) : (
          <div className={styles.cardList}>
            {latihanSoal.map((soal, qIdx) => {
              const isPreview = Boolean(previewMap[qIdx]);
              return (
                <article key={`${soal.id}-${qIdx}`} className={styles.questionCard}>
                  <div className={styles.cardHeader}>
                    <div className={styles.cardHeaderLeft}>
                      <span className={styles.qBadge}>Soal {qIdx + 1}</span>
                      <input
                        type="text"
                        className={styles.idInput}
                        value={soal.id}
                        onChange={(e) => handleUpdateField(qIdx, 'id', e.target.value)}
                        placeholder={`q${qIdx + 1}`}
                        aria-label={`ID soal ${qIdx + 1}`}
                        disabled={disabled}
                      />
                    </div>
                    <div className={styles.cardHeaderRight}>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() =>
                          setPreviewMap((prev) => ({ ...prev, [qIdx]: !prev[qIdx] }))
                        }
                        title={isPreview ? 'Kembali ke mode edit' : 'Pratinjau soal'}
                        aria-label={isPreview ? 'Edit soal' : 'Pratinjau soal'}
                      >
                        {isPreview ? <FaPenToSquare aria-hidden="true" /> : <FaEye aria-hidden="true" />}
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => handleMoveQuestion(qIdx, -1)}
                        disabled={disabled || qIdx === 0}
                        title="Pindah ke atas"
                        aria-label="Pindah soal ke atas"
                      >
                        <FaArrowUp aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => handleMoveQuestion(qIdx, 1)}
                        disabled={disabled || qIdx === latihanSoal.length - 1}
                        title="Pindah ke bawah"
                        aria-label="Pindah soal ke bawah"
                      >
                        <FaArrowDown aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                        onClick={() => handleDeleteQuestion(qIdx)}
                        disabled={disabled}
                        title="Hapus soal"
                        aria-label="Hapus soal"
                      >
                        <FaTrashCan aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {isPreview ? (
                    <div className={styles.previewBody}>
                      <div className={styles.previewQuestion}>
                        <RichMathContent content={soal.question} mediaList={mediaList} />
                      </div>
                      <ul className={styles.previewOptions}>
                        {soal.options.map((opt, optIdx) => {
                          const isCorrect = Number(soal.answer) === optIdx;
                          return (
                            <li
                              key={optIdx}
                              className={`${styles.previewOptionItem} ${isCorrect ? styles.previewOptionCorrect : ''}`}
                            >
                              <RichMathContent content={opt} mediaList={mediaList} inline />
                              {isCorrect && <span className={styles.correctMark}>Benar</span>}
                            </li>
                          );
                        })}
                      </ul>
                      {soal.explanation && (
                        <div className={styles.previewExplanation}>
                          <strong>Pembahasan:</strong>
                          <RichMathContent content={soal.explanation} mediaList={mediaList} />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className={styles.cardBody}>
                      {/* Input Pertanyaan + Chip <br> & Media */}
                      <div className={styles.fieldGroup}>
                        <div className={styles.fieldLabelRow}>
                          <label className={styles.fieldLabel}>Pertanyaan</label>
                          <div className={styles.chipRow}>
                            <button
                              type="button"
                              className={styles.chipBtn}
                              disabled={disabled}
                              onClick={() => insertAtCursor(qIdx, 'question', '<br>')}
                              title="Sisipkan baris baru (enter)"
                            >
                              &lt;br&gt;
                            </button>
                            <button
                              type="button"
                              className={styles.chipBtn}
                              disabled={disabled}
                              onClick={() => insertAtCursor(qIdx, 'question', '$$\\frac{a}{b}$$')}
                              title="Sisipkan rumus pecahan KaTeX"
                            >
                              Rumus
                            </button>
                            {mediaList.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                className={styles.chipBtn}
                                disabled={disabled}
                                onClick={() =>
                                  insertAtCursor(qIdx, 'question', `<br>{${m.nama}}`)
                                }
                                title={`Sisipkan media ${m.nama} di bawah teks`}
                              >
                                <FaPhotoFilm aria-hidden="true" />
                                <span>{`{${m.nama}}`}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                        <textarea
                          ref={(el) => {
                            questionRefs.current[qIdx] = el;
                          }}
                          className={styles.smallTextarea}
                          placeholder="Tulis soal di sini... Gunakan <br>{nama_media} untuk menampilkan gambar di bawah soal."
                          value={soal.question}
                          onChange={(e) => handleUpdateField(qIdx, 'question', e.target.value)}
                          disabled={disabled}
                        />
                      </div>

                      {/* Pilihan Jawaban + Radio Answer Index */}
                      <div className={styles.fieldGroup}>
                        <div className={styles.fieldLabelRow}>
                          <label className={styles.fieldLabel}>
                            Pilihan Jawaban (pilih satu jawaban benar)
                          </label>
                          <button
                            type="button"
                            className={styles.chipBtn}
                            onClick={() => handleAddOption(qIdx)}
                            disabled={disabled}
                          >
                            <FaPlus aria-hidden="true" />
                            <span>Opsi</span>
                          </button>
                        </div>

                        <div className={styles.optionsList}>
                          {soal.options.map((opt, optIdx) => {
                            const isCorrect = Number(soal.answer) === optIdx;
                            return (
                              <div key={optIdx} className={styles.optionRow}>
                                <label
                                  className={styles.radioLabel}
                                  title={`Jadikan opsi index ${optIdx} sebagai jawaban benar`}
                                >
                                  <input
                                    type="radio"
                                    name={`answer-${qIdx}`}
                                    checked={isCorrect}
                                    onChange={() => handleUpdateField(qIdx, 'answer', optIdx)}
                                    disabled={disabled}
                                  />
                                  <span className={styles.indexTag}>{optIdx}</span>
                                </label>
                                <input
                                  type="text"
                                  className={styles.optionInput}
                                  value={opt}
                                  onChange={(e) =>
                                    handleUpdateOption(qIdx, optIdx, e.target.value)
                                  }
                                  placeholder={`Opsi index ${optIdx}`}
                                  disabled={disabled}
                                />
                                {soal.options.length > 2 && (
                                  <button
                                    type="button"
                                    className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                                    onClick={() => handleRemoveOption(qIdx, optIdx)}
                                    disabled={disabled}
                                    title="Hapus opsi"
                                    aria-label="Hapus opsi"
                                  >
                                    <FaTrashCan aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Pembahasan */}
                      <div className={styles.fieldGroup}>
                        <div className={styles.fieldLabelRow}>
                          <label className={styles.fieldLabel}>Pembahasan</label>
                          <div className={styles.chipRow}>
                            <button
                              type="button"
                              className={styles.chipBtn}
                              disabled={disabled}
                              onClick={() => insertAtCursor(qIdx, 'explanation', '<br>')}
                            >
                              &lt;br&gt;
                            </button>
                          </div>
                        </div>
                        <textarea
                          ref={(el) => {
                            explanationRefs.current[qIdx] = el;
                          }}
                          className={styles.smallTextarea}
                          placeholder="Tulis langkah penyelesaian atau pembahasan soal..."
                          value={soal.explanation}
                          onChange={(e) =>
                            handleUpdateField(qIdx, 'explanation', e.target.value)
                          }
                          disabled={disabled}
                        />
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )
      )}
    </div>
  );
};

export default LatihanEditorTab;
