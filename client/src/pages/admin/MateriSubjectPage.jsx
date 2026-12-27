// client/src/pages/admin/MateriSubjectPage.jsx
// Halaman detail satu bab (materi/{mapelId}/{babId}) untuk melihat urutan materi,
// mengubah status, mengedit, menghapus, dan menuju halaman tambah Materi Baru.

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
  fetchBabInfo,
  fetchMateriInBab,
  updateBab,
  updateMateri,
  deleteMateri,
  formatFirestoreError,
} from '../../services/materiAdminService';
import styles from './AdminPages.module.css';

const MateriSubjectPage = () => {
  const { mapelId: rawMapelId, babId: rawBabId } = useParams();
  const navigate = useNavigate();

  const mapelId = decodeURIComponent(rawMapelId || '');
  const babId = decodeURIComponent(rawBabId || '');

  const [babInfo, setBabInfo] = useState({
    mapelId,
    mapelNama: mapelId,
    id: babId,
    judul: babId,
    tingkat: 'semua',
  });
  const [materiList, setMateriList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [savingBabLevel, setSavingBabLevel] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    if (!mapelId || !babId) return;
    setLoading(true);
    setLoadError('');
    try {
      const [info, items] = await Promise.all([
        fetchBabInfo(mapelId, babId),
        fetchMateriInBab(mapelId, babId),
      ]);
      setBabInfo(info);
      setMateriList(items);
    } catch (error) {
      console.error('Gagal memuat materi dalam bab:', error);
      setLoadError(formatFirestoreError(error, 'Gagal memuat daftar materi dari Firestore.'));
    } finally {
      setLoading(false);
    }
  }, [mapelId, babId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleBabTingkatChange = async (nextTingkat) => {
    const normalized = normalizeAdminLevel(nextTingkat);
    setSavingBabLevel(true);
    try {
      const updated = await updateBab(mapelId, babId, { tingkat: normalized });
      setBabInfo((prev) => ({ ...prev, tingkat: updated.tingkat }));
      toast.success(`Kategori bab diubah ke ${getAdminLevelLabel(updated.tingkat)}.`);
    } catch (error) {
      console.error('Gagal memperbarui kategori bab:', error);
      toast.error(formatFirestoreError(error, 'Gagal memperbarui kategori bab.'));
    } finally {
      setSavingBabLevel(false);
    }
  };

  const handleToggleStatus = async (item) => {
    const nextStatus = item.status === 'Aktif' ? 'Draft' : 'Aktif';
    try {
      await updateMateri(mapelId, babId, item.id, {
        judul: item.judul || '',
        konten: item.konten || '',
        status: nextStatus,
        index: item.index ?? 0,
      });
      setMateriList((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, status: nextStatus } : m))
      );
      toast.success(`Status diubah menjadi ${nextStatus}.`);
    } catch (error) {
      console.error('Gagal memperbarui status:', error);
      toast.error(formatFirestoreError(error, 'Gagal memperbarui status materi.'));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteMateri(mapelId, babId, deleteTarget.id);
      setMateriList((prev) => prev.filter((m) => m.id !== deleteTarget.id));
      toast.success(`Materi "${deleteTarget.judul}" berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (error) {
      console.error('Gagal menghapus materi:', error);
      toast.error(formatFirestoreError(error, 'Gagal menghapus materi.'));
    } finally {
      setDeleting(false);
    }
  };

  const basePath = `/admin/materi/${encodeURIComponent(mapelId)}/${encodeURIComponent(babId)}`;

  return (
    <div className={styles.page}>
      <button
        type="button"
        className={styles.backBtn}
        onClick={() => navigate('/admin/materi')}
      >
        <FaArrowLeft aria-hidden="true" />
        <span>Kembali ke Daftar Bab</span>
      </button>

      <div className={styles.headerRow}>
        <div>
          <span className={styles.babMetaLine}>
            {mapelId} · {babId} · {getAdminLevelLabel(babInfo.tingkat)}
          </span>
          <h1 className={styles.title}>{babInfo.judul}</h1>
          <p className={styles.subtitle}>
            Path Firestore: materi/{mapelId}/{babId} · Diurutkan berdasarkan index
          </p>
          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <label htmlFor="bab-level-select" className={styles.label} style={{ margin: 0 }}>
              Kategori Bab:
            </label>
            <select
              id="bab-level-select"
              className={styles.select}
              style={{ width: 'auto', minWidth: 210, padding: '6px 12px' }}
              value={normalizeAdminLevel(babInfo.tingkat)}
              onChange={(e) => handleBabTingkatChange(e.target.value)}
              disabled={savingBabLevel || loading}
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
                  suggestedIndex: materiList.length + 1,
                  babJudul: babInfo.judul,
                  babTingkat: babInfo.tingkat,
                },
              })
            }
          >
            <FaPlus aria-hidden="true" />
            <span>Materi Baru</span>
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
          <div className={styles.emptyState}>Memuat materi dari Firestore...</div>
        ) : materiList.length === 0 ? (
          <div className={styles.emptyState}>
            Belum ada materi di bab ini. Klik tombol <strong>Materi Baru</strong> untuk menambahkan materi pertama.
          </div>
        ) : (
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.numericCell} style={{ width: 72 }}>Index</th>
                  <th>Materi</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {materiList.map((item) => (
                  <tr key={item.id}>
                    <td className={styles.numericCell}>
                      {item.index ?? 0}
                    </td>
                    <td>
                      <div className={styles.primaryCell}>
                        <span className={styles.cellMain}>{item.judul}</span>
                        <span className={styles.contentPreview}>{item.konten}</span>
                        {Array.isArray(item.latihanSoal) && item.latihanSoal.length > 0 && (
                          <span className={styles.pathMeta}>
                            {item.latihanSoal.length} soal latihan
                          </span>
                        )}
                      </div>
                    </td>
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
                              state: { babJudul: babInfo.judul },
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
                ))}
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
            <h2 className={styles.modalTitle}>Hapus Materi</h2>
            <p className={styles.modalCopy}>
              Hapus materi <strong>{deleteTarget.judul}</strong> secara permanen dari Firestore?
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

export default MateriSubjectPage;
