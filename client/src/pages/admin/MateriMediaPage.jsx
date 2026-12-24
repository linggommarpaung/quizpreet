// client/src/pages/admin/MateriMediaPage.jsx
// Halaman manajemen media khusus satu bab:
// Upload gambar (JPG/PNG/WebP/GIF) & video (MP4/WebM/OGG/MOV) ke Firebase Storage
// dengan struktur path: materi/{mapelId}/{babId}/{fileName}
// serta edit nama placeholder {nama_medianya} dan hapus media.

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FaArrowLeft,
  FaCloudArrowUp,
  FaImage,
  FaVideo,
  FaCopy,
  FaPenToSquare,
  FaTrashCan,
} from 'react-icons/fa6';
import {
  fetchBabInfo,
  fetchMediaInBab,
  uploadMediaInBab,
  renameMediaInBab,
  deleteMediaInBab,
  normalizeMediaName,
  normalizeMediaNameKeepDotless,
  validateMediaFile,
  formatFileSize,
  formatFirestoreError,
  formatStorageError,
} from '../../services/materiAdminService';
import styles from './AdminPages.module.css';

const ACCEPT_ATTR =
  'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/ogg,video/quicktime';

const MateriMediaPage = () => {
  const { mapelId: rawMapelId, babId: rawBabId } = useParams();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const mapelId = decodeURIComponent(rawMapelId || '');
  const babId = decodeURIComponent(rawBabId || '');

  const [babInfo, setBabInfo] = useState({
    mapelId,
    mapelNama: mapelId,
    id: babId,
    judul: babId,
  });
  const [mediaList, setMediaList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // State Upload
  const [selectedFile, setSelectedFile] = useState(null);
  const [mediaName, setMediaName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // State Edit Nama
  const [renameTarget, setRenameTarget] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [renaming, setRenaming] = useState(false);

  // State Hapus
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const backPath = `/admin/materi/${encodeURIComponent(mapelId)}/${encodeURIComponent(babId)}`;

  const loadData = useCallback(async () => {
    if (!mapelId || !babId) return;
    setLoading(true);
    setLoadError('');
    try {
      const [info, items] = await Promise.all([
        fetchBabInfo(mapelId, babId),
        fetchMediaInBab(mapelId, babId),
      ]);
      setBabInfo(info);
      setMediaList(items);
    } catch (error) {
      console.error('Gagal memuat daftar media bab:', error);
      setLoadError(formatFirestoreError(error, 'Gagal memuat daftar media dari Firestore.'));
    } finally {
      setLoading(false);
    }
  }, [mapelId, babId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      validateMediaFile(file);
      setSelectedFile(file);
      const suggested = normalizeMediaName(file.name);
      setMediaName(suggested || 'media_bab');
    } catch (err) {
      toast.error(err.message);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      toast.error('Pilih file foto, webp, atau video terlebih dahulu.');
      return;
    }

    const cleanName = normalizeMediaNameKeepDotless(mediaName);
    if (!cleanName) {
      toast.error('Masukkan nama media yang valid.');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    try {
      const created = await uploadMediaInBab(
        mapelId,
        babId,
        selectedFile,
        cleanName,
        (pct) => setUploadProgress(pct)
      );
      setMediaList((prev) =>
        [...prev, created].sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || '')))
      );
      toast.success(`Media {${created.nama}} berhasil diupload.`);
      setSelectedFile(null);
      setMediaName('');
      setUploadProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (error) {
      console.error('Gagal upload media:', error);
      toast.error(formatStorageError(error, formatFirestoreError(error, 'Gagal mengupload media.')));
    } finally {
      setUploading(false);
    }
  };

  const handleCopyShortcode = async (nama) => {
    const token = `{${nama}}`;
    try {
      await navigator.clipboard.writeText(token);
      toast.success(`Disalin: ${token}`);
    } catch {
      toast.success(`Gunakan kode: ${token}`);
    }
  };

  const handleOpenRename = (item) => {
    setRenameTarget(item);
    setRenameValue(item.nama || '');
  };

  const handleConfirmRename = async (e) => {
    e.preventDefault();
    if (!renameTarget) return;
    setRenaming(true);
    try {
      const nextName = await renameMediaInBab(mapelId, babId, renameTarget.id, renameValue);
      setMediaList((prev) =>
        prev
          .map((item) => (item.id === renameTarget.id ? { ...item, nama: nextName } : item))
          .sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || '')))
      );
      toast.success(`Nama media diubah menjadi {${nextName}}.`);
      setRenameTarget(null);
      setRenameValue('');
    } catch (error) {
      console.error('Gagal mengubah nama media:', error);
      toast.error(formatFirestoreError(error, 'Gagal mengubah nama media.'));
    } finally {
      setRenaming(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteMediaInBab(mapelId, deleteTarget);
      setMediaList((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      toast.success(`Media {${deleteTarget.nama}} berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (error) {
      console.error('Gagal menghapus media:', error);
      toast.error(formatStorageError(error, 'Gagal menghapus media.'));
    } finally {
      setDeleting(false);
    }
  };

  const normalizedPreviewName = normalizeMediaNameKeepDotless(mediaName);

  return (
    <div className={styles.page}>
      <button type="button" className={styles.backBtn} onClick={() => navigate(backPath)}>
        <FaArrowLeft aria-hidden="true" />
        <span>Kembali ke {babId}</span>
      </button>

      <div className={styles.headerRow}>
        <div>
          <span className={styles.babMetaLine}>
            {mapelId} · {babId} — {babInfo.judul}
          </span>
          <h1 className={styles.title}>Manajemen Media Bab</h1>
          <p className={styles.subtitle}>
            Folder Storage: materi/{mapelId}/{babId}/{'{file}'} · Ketik <code>{'{nama_medianya}'}</code> di dalam materi
          </p>
        </div>
      </div>

      {loadError && <div className={styles.errorBanner}>{loadError}</div>}

      {/* Form Upload Media */}
      <form className={styles.mediaUploadPanel} onSubmit={handleUpload}>
        <h2 className={styles.modalTitle}>Upload Media Baru</h2>
        <div className={styles.fieldRow}>
          <div className={styles.field}>
            <label htmlFor="media-file" className={styles.label}>
              Pilih File (JPG, PNG, WebP, GIF, MP4, WebM, OGG, MOV)
            </label>
            <input
              ref={fileInputRef}
              id="media-file"
              type="file"
              accept={ACCEPT_ATTR}
              className={styles.fileInput}
              onChange={handleFileChange}
              disabled={uploading}
            />
            {selectedFile && (
              <span className={styles.pathMeta}>
                {selectedFile.name} · {formatFileSize(selectedFile.size)}
              </span>
            )}
          </div>

          <div className={styles.field}>
            <label htmlFor="media-name" className={styles.label}>
              Nama Media (untuk pemanggilan)
            </label>
            <input
              id="media-name"
              type="text"
              className={styles.input}
              placeholder="Contoh: grafik_fungsi_kuadrat"
              value={mediaName}
              onChange={(e) => setMediaName(e.target.value)}
              disabled={uploading}
              required
            />
            <span className={styles.pathMeta}>
              Kode di materi:{' '}
              <strong>{`{${normalizedPreviewName || 'nama_medianya'}}`}</strong>
            </span>
          </div>
        </div>

        {uploading && (
          <div className={styles.progressWrap} aria-live="polite">
            <div className={styles.progressTrack}>
              <div
                className={styles.progressFill}
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <span className={styles.pathMeta}>Mengupload... {uploadProgress}%</span>
          </div>
        )}

        <div className={styles.formActions}>
          <button
            type="submit"
            className={styles.primaryBtn}
            disabled={uploading || !selectedFile || !normalizedPreviewName}
          >
            <FaCloudArrowUp aria-hidden="true" />
            <span>{uploading ? `Mengupload ${uploadProgress}%` : 'Upload Media'}</span>
          </button>
        </div>
      </form>

      {/* Galeri Media Bab */}
      <section aria-label="Daftar media bab">
        {loading ? (
          <div className={styles.panel}>
            <div className={styles.emptyState}>Memuat media bab...</div>
          </div>
        ) : mediaList.length === 0 ? (
          <div className={styles.panel}>
            <div className={styles.emptyState}>
              Belum ada media di bab ini. Upload foto, webp, atau video melalui form di atas.
            </div>
          </div>
        ) : (
          <div className={styles.mediaGrid}>
            {mediaList.map((item) => {
              const isVideo =
                item.kind === 'video' || String(item.contentType || '').startsWith('video/');
              return (
                <article key={item.id} className={styles.mediaCard}>
                  <div className={styles.mediaThumb}>
                    {isVideo ? (
                      <video
                        src={item.url}
                        controls
                        preload="metadata"
                        playsInline
                        className={styles.mediaThumbEl}
                      />
                    ) : (
                      <img
                        src={item.url}
                        alt={item.nama}
                        loading="lazy"
                        className={styles.mediaThumbEl}
                      />
                    )}
                  </div>

                  <div className={styles.mediaBody}>
                    <div className={styles.mediaMetaRow}>
                      <span className={styles.mediaTypeLabel}>
                        {isVideo ? (
                          <FaVideo aria-hidden="true" />
                        ) : (
                          <FaImage aria-hidden="true" />
                        )}
                        <span>{isVideo ? 'Video' : 'Gambar'}</span>
                      </span>
                      <span className={styles.pathMeta}>{formatFileSize(item.size)}</span>
                    </div>

                    <button
                      type="button"
                      className={styles.shortcodeBtn}
                      onClick={() => handleCopyShortcode(item.nama)}
                      title="Klik untuk menyalin kode pemanggilan"
                    >
                      <code>{`{${item.nama}}`}</code>
                      <FaCopy aria-hidden="true" />
                    </button>

                    <span className={styles.mediaFileMeta} title={item.storagePath}>
                      {item.storageFileName || item.originalFileName}
                    </span>

                    <div className={styles.mediaActions}>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() => handleOpenRename(item)}
                      >
                        <FaPenToSquare aria-hidden="true" />
                        <span>Edit Nama</span>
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
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal Edit Nama Media */}
      {renameTarget && (
        <div
          className={styles.modalBackdrop}
          onClick={() => !renaming && setRenameTarget(null)}
        >
          <form
            className={styles.modalCard}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmRename}
          >
            <h2 className={styles.modalTitle}>Edit Nama Media</h2>
            <p className={styles.modalCopy}>
              Perbarui nama pemanggilan media. Setelah diubah, gunakan kode{' '}
              <strong>{`{${normalizeMediaNameKeepDotless(renameValue) || 'nama_baru'}}`}</strong>{' '}
              di dalam materi.
            </p>
            <div className={styles.field}>
              <label htmlFor="rename-media-input" className={styles.label}>
                Nama Media
              </label>
              <input
                id="rename-media-input"
                type="text"
                className={styles.input}
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                disabled={renaming}
                autoFocus
                required
              />
            </div>
            <div className={styles.formActions}>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setRenameTarget(null)}
                disabled={renaming}
              >
                Batal
              </button>
              <button
                type="submit"
                className={styles.primaryBtn}
                disabled={renaming || !normalizeMediaNameKeepDotless(renameValue)}
              >
                {renaming ? 'Menyimpan...' : 'Simpan Nama'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Media */}
      {deleteTarget && (
        <div
          className={styles.modalBackdrop}
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <h2 className={styles.modalTitle}>Hapus Media</h2>
            <p className={styles.modalCopy}>
              Hapus media <strong>{`{${deleteTarget.nama}}`}</strong> dari Firebase Storage dan daftar bab?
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

export default MateriMediaPage;
