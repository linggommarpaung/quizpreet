// client/src/pages/admin/QuizPackagePage.jsx
// Halaman detail satu paket quiz (quiz/{mapelId}/{paketId}) untuk melihat daftar kuis,
// mengubah status Aktif/Draft, mengedit, menghapus, dan menuju halaman Kuis Baru / Tambah Media.

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaArrowLeft, FaPlus, FaPenToSquare, FaTrashCan, FaPhotoFilm } from 'react-icons/fa6';
import {
  ADMIN_LEVEL_OPTIONS,
  getAdminLevelLabel,
  normalizeAdminLevel,
} from '../../constants/learningLevel';
import {
  fetchPaketInfo,
  fetchQuizSetsInPaket,
  updatePaket,
  updateQuizSet,
  deleteQuizSet,
  formatPaketLabel,
  formatPaketShortCode,
  formatQuizFirestoreError,
} from '../../services/quizAdminService';
import styles from './AdminPages.module.css';

const QuizPackagePage = () => {
  const { mapelId: rawMapelId, paketId: rawPaketId } = useParams();
  const navigate = useNavigate();

  const mapelId = decodeURIComponent(rawMapelId || '');
  const paketId = decodeURIComponent(rawPaketId || '');

  const [paketInfo, setPaketInfo] = useState({
    mapelId,
    mapelNama: mapelId,
    id: paketId,
    nomor: Number(String(paketId).replace(/[^\d]/g, '')) || 1,
    judul: paketId,
    tingkat: 'semua',
  });
  const [quizList, setQuizList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [savingPaketLevel, setSavingPaketLevel] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    if (!mapelId || !paketId) return;
    setLoading(true);
    setLoadError('');
    try {
      const [info, items] = await Promise.all([
        fetchPaketInfo(mapelId, paketId),
        fetchQuizSetsInPaket(mapelId, paketId),
      ]);
      setPaketInfo(info);
      setQuizList(items);
    } catch (error) {
      console.error('Gagal memuat daftar kuis dalam paket:', error);
      setLoadError(
        formatQuizFirestoreError(error, 'Gagal memuat daftar kuis dari Firestore.')
      );
    } finally {
      setLoading(false);
    }
  }, [mapelId, paketId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePaketTingkatChange = async (nextTingkat) => {
    const normalized = normalizeAdminLevel(nextTingkat);
    setSavingPaketLevel(true);
    try {
      const updated = await updatePaket(mapelId, paketId, { tingkat: normalized });
      setPaketInfo((prev) => ({ ...prev, tingkat: updated.tingkat }));
      toast.success(`Kategori paket diubah ke ${getAdminLevelLabel(updated.tingkat)}.`);
    } catch (error) {
      console.error('Gagal memperbarui kategori paket:', error);
      toast.error(formatQuizFirestoreError(error, 'Gagal memperbarui kategori paket quiz.'));
    } finally {
      setSavingPaketLevel(false);
    }
  };

  const handleToggleStatus = async (item) => {
    const nextStatus = item.status === 'Aktif' ? 'Draft' : 'Aktif';
    try {
      await updateQuizSet(mapelId, paketId, item.id, {
        judul: item.judul || '',
        status: nextStatus,
        index: item.index ?? 0,
      });
      setQuizList((prev) =>
        prev.map((q) => (q.id === item.id ? { ...q, status: nextStatus } : q))
      );
      toast.success(`Status diubah menjadi ${nextStatus}.`);
    } catch (error) {
      console.error('Gagal memperbarui status kuis:', error);
      toast.error(formatQuizFirestoreError(error, 'Gagal memperbarui status kuis.'));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteQuizSet(mapelId, paketId, deleteTarget.id);
      setQuizList((prev) => prev.filter((q) => q.id !== deleteTarget.id));
      toast.success(`Kuis "${deleteTarget.judul}" berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (error) {
      console.error('Gagal menghapus kuis:', error);
      toast.error(formatQuizFirestoreError(error, 'Gagal menghapus kuis.'));
    } finally {
      setDeleting(false);
    }
  };

  const basePath = `/admin/quiz/${encodeURIComponent(mapelId)}/${encodeURIComponent(paketId)}`;
  const paketCode = formatPaketShortCode(paketInfo);
  const paketLabel = formatPaketLabel(paketInfo);

  return (
    <div className={styles.page}>
      <button
        type="button"
        className={styles.backBtn}
        onClick={() => navigate('/admin/quiz')}
      >
        <FaArrowLeft aria-hidden="true" />
        <span>Kembali ke Daftar Paket</span>
      </button>

      <div className={styles.headerRow}>
        <div>
          <span className={styles.babMetaLine}>
            {mapelId} · {paketCode} · {paketLabel} · {getAdminLevelLabel(paketInfo.tingkat)}
          </span>
          <h1 className={styles.title}>{paketInfo.judul}</h1>
          <p className={styles.subtitle}>
            Path Firestore: quiz/{mapelId}/{paketId} · Diurutkan berdasarkan index
          </p>
          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <label htmlFor="paket-level-select" className={styles.label} style={{ margin: 0 }}>
              Kategori Paket:
            </label>
            <select
              id="paket-level-select"
              className={styles.select}
              style={{ width: 'auto', minWidth: 210, padding: '6px 12px' }}
              value={normalizeAdminLevel(paketInfo.tingkat)}
              onChange={(e) => handlePaketTingkatChange(e.target.value)}
              disabled={savingPaketLevel || loading}
            >
              {ADMIN_LEVEL_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className={styles.headerActionsStack}>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() =>
              navigate(`${basePath}/baru`, {
                state: {
                  suggestedIndex: quizList.length + 1,
                  paketJudul: paketInfo.judul,
                  paketTingkat: paketInfo.tingkat,
                },
              })
            }
          >
            <FaPlus aria-hidden="true" />
            <span>Kuis Baru</span>
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            style={{ padding: '10px 18px', fontSize: '0.86rem', fontWeight: 700 }}
            onClick={() => navigate(`${basePath}/media`)}
          >
            <FaPhotoFilm aria-hidden="true" />
            <span>Tambah Media</span>
          </button>
        </div>
      </div>

      {loadError && <div className={styles.errorBanner}>{loadError}</div>}

      <div className={styles.panel}>
        {loading ? (
          <div className={styles.emptyState}>Memuat daftar kuis dari Firestore...</div>
        ) : quizList.length === 0 ? (
          <div className={styles.emptyState}>
            Belum ada kumpulan soal di {paketLabel}. Klik tombol <strong>Kuis Baru</strong> untuk menambah soal secara manual atau impor JSON.
          </div>
        ) : (
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.numericCell} style={{ width: 72 }}>Index</th>
                  <th>Judul Kuis</th>
                  <th className={styles.numericCell}>Jumlah Soal</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {quizList.map((item) => {
                  const totalSoal = Array.isArray(item.soal)
                    ? item.soal.length
                    : Number(item.questionCount) || 0;
                  return (
                    <tr key={item.id}>
                      <td className={styles.numericCell}>{item.index ?? 0}</td>
                      <td>
                        <div className={styles.primaryCell}>
                          <span className={styles.cellMain}>{item.judul}</span>
                          <span className={styles.pathMeta}>ID: {item.id}</span>
                        </div>
                      </td>
                      <td className={styles.numericCell}>{totalSoal} soal</td>
                      <td>
                        <span
                          className={
                            item.status === 'Aktif'
                              ? styles.statusTextActive
                              : styles.statusTextDraft
                          }
                        >
                          {item.status || 'Draft'}
                        </span>
                      </td>
                      <td>
                        <div className={styles.actionsCell}>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            onClick={() => handleToggleStatus(item)}
                          >
                            {item.status === 'Aktif' ? 'Draft' : 'Aktifkan'}
                          </button>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            onClick={() =>
                              navigate(`${basePath}/${encodeURIComponent(item.id)}/edit`, {
                                state: { paketJudul: paketInfo.judul },
                              })
                            }
                          >
                            <FaPenToSquare aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            className={styles.dangerBtn}
                            onClick={() => setDeleteTarget(item)}
                          >
                            <FaTrashCan aria-hidden="true" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {deleteTarget && (
        <div
          className={styles.modalBackdrop}
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <h2 className={styles.modalTitle}>Hapus Kuis</h2>
            <p className={styles.modalCopy}>
              Hapus kuis <strong>{deleteTarget.judul}</strong> secara permanen dari Firestore?
            </p>
            <div className={styles.formActions}>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Batal
              </button>
              <button
                type="button"
                className={styles.dangerBtn}
                onClick={handleConfirmDelete}
                disabled={deleting}
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default QuizPackagePage;
