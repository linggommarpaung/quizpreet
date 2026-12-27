// client/src/pages/admin/QuizEditorPage.jsx
// Halaman tambah / edit kuis di Firestore (tanpa konten, langsung soal manual / impor JSON):
// quiz/{mapelId}/{paketId}/{docIdOtomatis} -> { createdAt, judul, status, index, soal, questionCount }

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaArrowLeft, FaCloudArrowUp, FaPhotoFilm } from 'react-icons/fa6';
import LatihanEditorTab from '../../components/admin/LatihanEditorTab';
import {
  ADMIN_LEVEL_OPTIONS,
  normalizeAdminLevel,
} from '../../constants/learningLevel';
import {
  fetchPaketInfo,
  fetchQuizSetsInPaket,
  fetchSingleQuizSet,
  fetchMediaInPaket,
  createQuizSet,
  updateQuizSet,
  formatPaketLabel,
  formatPaketShortCode,
  formatQuizFirestoreError,
} from '../../services/quizAdminService';
import styles from './AdminPages.module.css';

const STATUS_OPTIONS = ['Aktif', 'Draft'];

const QuizEditorPage = () => {
  const { mapelId: rawMapelId, paketId: rawPaketId, quizDocId: rawQuizDocId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const mapelId = decodeURIComponent(rawMapelId || '');
  const paketId = decodeURIComponent(rawPaketId || '');
  const quizDocId = rawQuizDocId ? decodeURIComponent(rawQuizDocId) : null;
  const isEditMode = Boolean(quizDocId);

  const [paketInfo, setPaketInfo] = useState({
    mapelId,
    mapelNama: mapelId,
    id: paketId,
    nomor: Number(String(paketId).replace(/[^\d]/g, '')) || 1,
    judul: location.state?.paketJudul || paketId,
  });
  const [judul, setJudul] = useState('');
  const [status, setStatus] = useState('Aktif');
  const [tingkat, setTingkat] = useState('semua');
  const [index, setIndex] = useState(location.state?.suggestedIndex ?? 1);
  const [soalList, setSoalList] = useState([]);
  const [mediaList, setMediaList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');

  const backPath = `/admin/quiz/${encodeURIComponent(mapelId)}/${encodeURIComponent(paketId)}`;

  useEffect(() => {
    let active = true;
    const init = async () => {
      if (!mapelId || !paketId) return;
      setLoading(true);
      setLoadError('');
      try {
        const [info, paketMedia] = await Promise.all([
          fetchPaketInfo(mapelId, paketId),
          fetchMediaInPaket(mapelId, paketId).catch(() => []),
        ]);
        if (!active) return;
        setPaketInfo(info);
        setMediaList(paketMedia);

        if (isEditMode) {
          const existing = await fetchSingleQuizSet(mapelId, paketId, quizDocId);
          if (!active) return;
          if (!existing) {
            setLoadError('Dokumen kuis tidak ditemukan di Firestore.');
          } else {
            setJudul(existing.judul || '');
            setStatus(existing.status || 'Aktif');
            setTingkat(normalizeAdminLevel(existing.tingkat));
            setIndex(existing.index ?? 1);
            setSoalList(Array.isArray(existing.soal) ? existing.soal : []);
          }
        } else if (!location.state?.suggestedIndex) {
          const existingItems = await fetchQuizSetsInPaket(mapelId, paketId);
          if (!active) return;
          const maxIndex = existingItems.reduce(
            (max, item) => Math.max(max, Number(item.index) || 0),
            0
          );
          setIndex(maxIndex + 1);
        }
      } catch (error) {
        console.error('Gagal menyiapkan editor kuis:', error);
        if (active) {
          setLoadError(formatQuizFirestoreError(error, 'Gagal memuat data kuis.'));
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    init();
    return () => {
      active = false;
    };
  }, [mapelId, paketId, quizDocId, isEditMode, location.state?.suggestedIndex]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!judul.trim()) {
      toast.error('Judul kuis wajib diisi.');
      return;
    }

    if (soalList.length === 0) {
      toast.error('Tambahkan minimal 1 soal (manual atau impor JSON) sebelum menyimpan.');
      return;
    }

    for (let i = 0; i < soalList.length; i += 1) {
      const soal = soalList[i];
      if (!String(soal?.question || '').trim()) {
        toast.error(`Pertanyaan pada soal ke-${i + 1} tidak boleh kosong.`);
        return;
      }
      const opts = Array.isArray(soal?.options) ? soal.options : [];
      const nonEmptyOpts = opts.filter((opt) => String(opt || '').trim());
      if (opts.length < 2 || nonEmptyOpts.length < opts.length) {
        toast.error(`Semua pilihan jawaban pada soal ke-${i + 1} wajib diisi (minimal 2 opsi).`);
        return;
      }
      const ans = Number(soal?.answer);
      if (!Number.isInteger(ans) || ans < 0 || ans >= opts.length) {
        toast.error(`Pilih jawaban benar yang valid pada soal ke-${i + 1}.`);
        return;
      }
    }

    setSaving(true);
    try {
      if (isEditMode) {
        await updateQuizSet(mapelId, paketId, quizDocId, {
          judul,
          status,
          index,
          tingkat,
          soal: soalList,
        });
        toast.success('Kuis berhasil diperbarui di Firestore.');
      } else {
        await createQuizSet(mapelId, paketId, {
          judul,
          status,
          index,
          tingkat,
          soal: soalList,
        });
        toast.success('Kuis baru berhasil disimpan ke Firestore.');
      }
      navigate(backPath);
    } catch (error) {
      console.error('Gagal menyimpan kuis:', error);
      toast.error(formatQuizFirestoreError(error, 'Gagal menyimpan kuis ke Firestore.'));
    } finally {
      setSaving(false);
    }
  };

  const paketCode = formatPaketShortCode(paketInfo);
  const paketLabel = formatPaketLabel(paketInfo);

  return (
    <div className={styles.page}>
      <button type="button" className={styles.backBtn} onClick={() => navigate(backPath)}>
        <FaArrowLeft aria-hidden="true" />
        <span>Kembali ke {paketLabel}</span>
      </button>

      <div className={styles.headerRow}>
        <div>
          <span className={styles.babMetaLine}>
            {mapelId} · {paketCode} — {paketInfo.judul}
          </span>
          <h1 className={styles.title}>{isEditMode ? 'Edit Kuis' : 'Kuis Baru'}</h1>
          <p className={styles.subtitle}>
            Tujuan Firestore: quiz/{mapelId}/{paketId}/{isEditMode ? quizDocId : '{id otomatis}'}
          </p>
        </div>
        <button
          type="button"
          className={styles.secondaryBtn}
          style={{ padding: '10px 16px', fontSize: '0.84rem', fontWeight: 700 }}
          onClick={() => navigate(`${backPath}/media`)}
        >
          <FaPhotoFilm aria-hidden="true" />
          <span>Kelola Media ({mediaList.length})</span>
        </button>
      </div>

      {loadError && <div className={styles.errorBanner}>{loadError}</div>}

      {loading ? (
        <div className={styles.panel}>
          <div className={styles.emptyState}>Menyiapkan halaman editor kuis...</div>
        </div>
      ) : (
        <form className={styles.editorPanel} style={{ maxWidth: 920 }} onSubmit={handleSubmit}>
          <div className={styles.field}>
            <label htmlFor="quiz-editor-judul" className={styles.label}>
              Judul Kuis
            </label>
            <input
              id="quiz-editor-judul"
              className={styles.input}
              placeholder="Contoh: Persamaan Linear — Latihan Dasar"
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              disabled={saving}
              required
            />
          </div>

          <div className={styles.fieldRow}>
            <div className={styles.field}>
              <label htmlFor="quiz-editor-tingkat" className={styles.label}>
                Kategori Jalur Belajar
              </label>
              <select
                id="quiz-editor-tingkat"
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
              <label htmlFor="quiz-editor-status" className={styles.label}>
                Status
              </label>
              <select
                id="quiz-editor-status"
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
              <label htmlFor="quiz-editor-index" className={styles.label}>
                Index (Urutan Kuis)
              </label>
              <input
                id="quiz-editor-index"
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

          <div className={styles.field}>
            <label className={styles.label}>
              Daftar Soal (Input Manual atau Import JSON · Tanpa Konten)
            </label>
            <LatihanEditorTab
              latihanSoal={soalList}
              onChange={setSoalList}
              mediaList={mediaList}
              disabled={saving}
            />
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
                  ? 'Menyimpan...'
                  : isEditMode
                    ? 'Simpan Perubahan'
                    : 'Simpan Kuis ke Firestore'}
              </span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export default QuizEditorPage;
