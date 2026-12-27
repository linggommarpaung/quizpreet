// client/src/pages/admin/MateriEditorPage.jsx
// Halaman tambah / edit materi di Firestore:
// materi/{mapelId}/{babId}/{uidOtomatis} -> { createdAt, judul, konten, status, index, latihanSoal }

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FaArrowLeft,
  FaCloudArrowUp,
  FaCode,
  FaEye,
  FaSquareRootVariable,
  FaPhotoFilm,
  FaListCheck,
} from 'react-icons/fa6';
import RichMathContent from '../../components/ui/RichMathContent';
import LatihanEditorTab from '../../components/admin/LatihanEditorTab';
import {
  ADMIN_LEVEL_OPTIONS,
  normalizeAdminLevel,
} from '../../constants/learningLevel';
import {
  fetchBabInfo,
  fetchMateriInBab,
  fetchSingleMateri,
  fetchMediaInBab,
  createMateri,
  updateMateri,
  formatFirestoreError,
} from '../../services/materiAdminService';
import styles from './AdminPages.module.css';

const STATUS_OPTIONS = ['Aktif', 'Draft'];

const KATEX_SNIPPETS = [
  { label: 'Pecahan', code: '$\\frac{a}{b}$' },
  { label: 'Akar', code: '$\\sqrt{x}$' },
  { label: 'Pangkat', code: '$x^{2}$' },
  { label: 'Integral', code: '$$\\int_{a}^{b} f(x)\\,dx$$' },
  { label: 'Sigma', code: '$$\\sum_{i=1}^{n} x_i$$' },
  { label: 'Limit', code: '$$\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1$$' },
  { label: 'Matriks', code: '$$\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}$$' },
  { label: 'Blok Rumus', code: '$$\n\n$$' },
];

const MateriEditorPage = () => {
  const { mapelId: rawMapelId, babId: rawBabId, materiId: rawMateriId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const mapelId = decodeURIComponent(rawMapelId || '');
  const babId = decodeURIComponent(rawBabId || '');
  const materiId = rawMateriId ? decodeURIComponent(rawMateriId) : null;
  const isEditMode = Boolean(materiId);

  const [babJudul, setBabJudul] = useState(location.state?.babJudul || babId);
  const [judul, setJudul] = useState('');
  const [konten, setKonten] = useState('');
  const [status, setStatus] = useState('Aktif');
  const [tingkat, setTingkat] = useState('semua');
  const [index, setIndex] = useState(location.state?.suggestedIndex ?? 1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [editorMode, setEditorMode] = useState('tulis'); // 'tulis' | 'latihan' | 'pratinjau'
  const [mediaList, setMediaList] = useState([]);
  const [latihanSoal, setLatihanSoal] = useState([]);
  const textareaRef = useRef(null);

  const backPath = `/admin/materi/${encodeURIComponent(mapelId)}/${encodeURIComponent(babId)}`;

  useEffect(() => {
    let active = true;
    const init = async () => {
      if (!mapelId || !babId) return;
      setLoading(true);
      setLoadError('');
      try {
        const [info, babMedia] = await Promise.all([
          fetchBabInfo(mapelId, babId),
          fetchMediaInBab(mapelId, babId).catch(() => []),
        ]);
        if (!active) return;
        setBabJudul(info.judul);
        setMediaList(babMedia);

        if (isEditMode) {
          const existing = await fetchSingleMateri(mapelId, babId, materiId);
          if (!active) return;
          if (!existing) {
            setLoadError('Dokumen materi tidak ditemukan di Firestore.');
          } else {
            setJudul(existing.judul || '');
            setKonten(existing.konten || '');
            setStatus(existing.status || 'Aktif');
            setTingkat(normalizeAdminLevel(existing.tingkat));
            setIndex(existing.index ?? 1);
            setLatihanSoal(Array.isArray(existing.latihanSoal) ? existing.latihanSoal : []);
          }
        } else if (!location.state?.suggestedIndex) {
          const existingItems = await fetchMateriInBab(mapelId, babId);
          if (!active) return;
          const maxIndex = existingItems.reduce(
            (max, item) => Math.max(max, Number(item.index) || 0),
            0
          );
          setIndex(maxIndex + 1);
        }
      } catch (error) {
        console.error('Gagal menyiapkan editor materi:', error);
        if (active) {
          setLoadError(formatFirestoreError(error, 'Gagal memuat data materi.'));
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    init();
    return () => {
      active = false;
    };
  }, [mapelId, babId, materiId, isEditMode, location.state?.suggestedIndex]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!judul.trim()) {
      toast.error('Judul materi wajib diisi.');
      return;
    }
    if (!konten.trim()) {
      setEditorMode('tulis');
      toast.error('Isi atau konten materi wajib diisi.');
      return;
    }

    for (let i = 0; i < latihanSoal.length; i += 1) {
      const soal = latihanSoal[i];
      if (!String(soal?.question || '').trim()) {
        setEditorMode('latihan');
        toast.error(`Pertanyaan pada soal ke-${i + 1} tidak boleh kosong.`);
        return;
      }
      const opts = Array.isArray(soal?.options) ? soal.options : [];
      const nonEmptyOpts = opts.filter((opt) => String(opt || '').trim());
      if (opts.length < 2 || nonEmptyOpts.length < opts.length) {
        setEditorMode('latihan');
        toast.error(`Semua pilihan jawaban pada soal ke-${i + 1} wajib diisi (minimal 2 opsi).`);
        return;
      }
      const ans = Number(soal?.answer);
      if (!Number.isInteger(ans) || ans < 0 || ans >= opts.length) {
        setEditorMode('latihan');
        toast.error(`Pilih jawaban benar yang valid pada soal ke-${i + 1}.`);
        return;
      }
    }

    setSaving(true);
    try {
      if (isEditMode) {
        await updateMateri(mapelId, babId, materiId, {
          judul,
          konten,
          status,
          index,
          tingkat,
          latihanSoal,
        });
        toast.success('Materi berhasil diperbarui di Firestore.');
      } else {
        await createMateri(mapelId, babId, {
          judul,
          konten,
          status,
          index,
          tingkat,
          latihanSoal,
        });
        toast.success('Materi baru berhasil diupload ke Firestore.');
      }
      navigate(backPath);
    } catch (error) {
      console.error('Gagal menyimpan materi:', error);
      toast.error(formatFirestoreError(error, 'Gagal menyimpan materi ke Firestore.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.page}>
      <button type="button" className={styles.backBtn} onClick={() => navigate(backPath)}>
        <FaArrowLeft aria-hidden="true" />
        <span>Kembali ke {babId}</span>
      </button>

      <div className={styles.headerRow}>
        <div>
          <span className={styles.babMetaLine}>
            {mapelId} · {babId} — {babJudul}
          </span>
          <h1 className={styles.title}>{isEditMode ? 'Edit Materi' : 'Materi Baru'}</h1>
          <p className={styles.subtitle}>
            Tujuan Firestore: materi/{mapelId}/{babId}/{isEditMode ? materiId : '{uid otomatis}'}
          </p>
        </div>
      </div>

      {loadError && <div className={styles.errorBanner}>{loadError}</div>}

      {loading ? (
        <div className={styles.panel}>
          <div className={styles.emptyState}>Menyiapkan halaman editor...</div>
        </div>
      ) : (
        <form className={styles.editorPanel} onSubmit={handleSubmit}>
          <div className={styles.field}>
            <label htmlFor="editor-judul" className={styles.label}>
              Judul Materi
            </label>
            <input
              id="editor-judul"
              className={styles.input}
              placeholder="Contoh: Pengertian Persamaan Linear Satu Variabel"
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              disabled={saving}
              required
            />
          </div>

          <div className={styles.field}>
            <div className={styles.editorLabelRow}>
              <label htmlFor={editorMode === 'tulis' ? 'editor-konten' : undefined} className={styles.label}>
                {editorMode === 'latihan'
                  ? 'Latihan Soal (Disimpan di key: latihanSoal)'
                  : 'Isi / Konten Materi (Mendukung HTML & KaTeX)'}
              </label>
              <div className={styles.editorModeTabs} role="tablist" aria-label="Mode editor konten">
                <button
                  type="button"
                  role="tab"
                  aria-selected={editorMode === 'tulis'}
                  className={`${styles.editorModeBtn} ${editorMode === 'tulis' ? styles.editorModeBtnActive : ''}`}
                  onClick={() => setEditorMode('tulis')}
                >
                  <FaCode aria-hidden="true" />
                  <span>Tulis</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={editorMode === 'latihan'}
                  className={`${styles.editorModeBtn} ${editorMode === 'latihan' ? styles.editorModeBtnActive : ''}`}
                  onClick={() => setEditorMode('latihan')}
                >
                  <FaListCheck aria-hidden="true" />
                  <span>{latihanSoal.length > 0 ? `Latihan (${latihanSoal.length})` : 'Latihan'}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={editorMode === 'pratinjau'}
                  className={`${styles.editorModeBtn} ${editorMode === 'pratinjau' ? styles.editorModeBtnActive : ''}`}
                  onClick={() => setEditorMode('pratinjau')}
                >
                  <FaEye aria-hidden="true" />
                  <span>Pratinjau</span>
                </button>
              </div>
            </div>

            {editorMode === 'tulis' ? (
              <>
                <div className={styles.mathToolbar} role="toolbar" aria-label="Sisipkan rumus KaTeX">
                  <span className={styles.mathToolbarLabel}>
                    <FaSquareRootVariable aria-hidden="true" />
                    <span>Rumus:</span>
                  </span>
                  {KATEX_SNIPPETS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      className={styles.mathChipBtn}
                      disabled={saving}
                      onClick={() => {
                        const el = textareaRef.current;
                        if (!el) {
                          setKonten((prev) => `${prev}${prev ? ' ' : ''}${item.code}`);
                          return;
                        }
                        const start = el.selectionStart ?? konten.length;
                        const end = el.selectionEnd ?? konten.length;
                        const nextValue = `${konten.slice(0, start)}${item.code}${konten.slice(end)}`;
                        setKonten(nextValue);
                        requestAnimationFrame(() => {
                          el.focus();
                          const caretPos = start + item.code.length;
                          el.setSelectionRange(caretPos, caretPos);
                        });
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {mediaList.length > 0 && (
                  <div className={styles.mathToolbar} role="toolbar" aria-label="Sisipkan media bab">
                    <span className={styles.mathToolbarLabel}>
                      <FaPhotoFilm aria-hidden="true" />
                      <span>Media:</span>
                    </span>
                    {mediaList.map((item) => {
                      const token = `{${item.nama}}`;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={styles.mathChipBtn}
                          disabled={saving}
                          onClick={() => {
                            const el = textareaRef.current;
                            if (!el) {
                              setKonten((prev) => `${prev}${prev ? '\n' : ''}${token}`);
                              return;
                            }
                            const start = el.selectionStart ?? konten.length;
                            const end = el.selectionEnd ?? konten.length;
                            const nextValue = `${konten.slice(0, start)}${token}${konten.slice(end)}`;
                            setKonten(nextValue);
                            requestAnimationFrame(() => {
                              el.focus();
                              const caretPos = start + token.length;
                              el.setSelectionRange(caretPos, caretPos);
                            });
                          }}
                        >
                          {token}
                        </button>
                      );
                    })}
                  </div>
                )}

                <textarea
                  ref={textareaRef}
                  id="editor-konten"
                  className={styles.textarea}
                  placeholder="Tulis kode HTML atau teks materi di sini. Contoh rumus: $x^2 + y^2 = r^2$, atau panggil media dengan {nama_medianya}"
                  value={konten}
                  onChange={(e) => setKonten(e.target.value)}
                  disabled={saving}
                  required
                />

                <p className={styles.mathHint}>
                  Format KaTeX: <code>$...$</code> atau <code>\(...\)</code> (sebaris), <code>$$...$$</code> atau <code>\[...\]</code> (blok). Panggil media bab dengan mengetik <code>{'{nama_medianya}'}</code>.
                </p>
              </>
            ) : editorMode === 'latihan' ? (
              <LatihanEditorTab
                latihanSoal={latihanSoal}
                onChange={setLatihanSoal}
                mediaList={mediaList}
                disabled={saving}
              />
            ) : (
              <div className={styles.previewBox} aria-label="Pratinjau materi HTML dan KaTeX">
                <RichMathContent
                  content={konten || '<p>Belum ada konten untuk dipratinjau.</p>'}
                  mediaList={mediaList}
                />
              </div>
            )}
          </div>

          <div className={styles.fieldRow}>
            <div className={styles.field}>
              <label htmlFor="editor-tingkat" className={styles.label}>
                Kategori Jalur Belajar
              </label>
              <select
                id="editor-tingkat"
                className={styles.select}
                value={tingkat}
                onChange={(e) => setTingkat(e.target.value)}
                disabled={saving}
              >
                {ADMIN_LEVEL_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label htmlFor="editor-status" className={styles.label}>
                Status
              </label>
              <select
                id="editor-status"
                className={styles.select}
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                disabled={saving}
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label htmlFor="editor-index" className={styles.label}>
                Index (Urutan Materi)
              </label>
              <input
                id="editor-index"
                type="number"
                min={0}
                step={1}
                className={styles.input}
                value={index}
                onChange={(e) => setIndex(e.target.value)}
                disabled={saving}
                required
              />
            </div>
          </div>

          <div className={styles.formActions}>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => navigate(backPath)}
              disabled={saving}
            >
              Batal
            </button>
            <button type="submit" className={styles.primaryBtn} disabled={saving}>
              <FaCloudArrowUp aria-hidden="true" />
              <span>
                {saving
                  ? 'Mengupload...'
                  : isEditMode
                    ? 'Simpan Perubahan'
                    : 'Upload ke Firestore'}
              </span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export default MateriEditorPage;
