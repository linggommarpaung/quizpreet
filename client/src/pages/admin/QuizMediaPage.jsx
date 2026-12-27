// client/src/pages/admin/QuizMediaPage.jsx
// Halaman manajemen media khusus satu paket quiz:
// Upload gambar (JPG/PNG/WebP/GIF) & video (MP4/WebM/OGG/MOV) ke Firebase Storage
// dengan struktur path: quiz/{mapelId}/{paketId}/{fileName}
//Dilengkapi pratinjau langsung sebelum & sesudah upload, salin shortcode {nama_media}, edit nama, dan hapus.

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
  fetchPaketInfo,
  fetchMediaInPaket,
  uploadMediaInPaket,
  renameMediaInPaket,
  deleteMediaInPaket,
  normalizeMediaName,
  normalizeMediaNameKeepDotless,
  validateMediaFile,
  formatFileSize,
  formatPaketLabel,
  formatPaketShortCode,
  formatQuizFirestoreError,
  formatQuizStorageError,
} from '../../services/quizAdminService';
import styles from './AdminPages.module.css';

const ACCEPT_ATTR =
  'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/ogg,video/quicktime';

const QuizMediaPage = () => {
  const { mapelId: rawMapelId, paketId: rawPaketId } = useParams();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const mapelId = decodeURIComponent(rawMapelId || '');
  const paketId = decodeURIComponent(rawPaketId || '');

  const [paketInfo, setPaketInfo] = useState({
    mapelId,
    mapelNama: mapelId,
    id: paketId,
    nomor: Number(String(paketId).replace(/[^\d]/g, '')) || 1,
    judul: paketId,
  });
  const [mediaList, setMediaList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // State Upload + pratinjau lokal sebelum upload
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedFileKind, setSelectedFileKind] = useState('image');
  const [localPreviewUrl, setLocalPreviewUrl] = useState('');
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

  const backPath = `/admin/quiz/${encodeURIComponent(mapelId)}/${encodeURIComponent(paketId)}`;

  // Bersihkan URL blob pratinjau lokal saat file berubah atau komponen unmount
  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  const loadData = useCallback(async () => {
    if (!mapelId || !paketId) return;
    setLoading(true);
    setLoadError('');
    try {
      const [info, items] = await Promise.all([
        fetchPaketInfo(mapelId, paketId),
        fetchMediaInPaket(mapelId, paketId),
      ]);
      setPaketInfo(info);
      setMediaList(items);
    } catch (error) {
      console.error('Gagal memuat daftar media paket quiz:', error);
      setLoadError(
        formatQuizFirestoreError(error, 'Gagal memuat daftar media dari Firestore.')
      );
    } finally {
      setLoading(false);
    }
  }, [mapelId, paketId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const clearSelectedFile = () => {
    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
      setLocalPreviewUrl('');
    }
    setSelectedFile(null);
    setMediaName('');
    setUploadProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const { kind } = validateMediaFile(file);
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
      setSelectedFile(file);
      setSelectedFileKind(kind);
      setLocalPreviewUrl(URL.createObjectURL(file));
      const suggested = normalizeMediaName(file.name);
      setMediaName(suggested || 'media_quiz');
    } catch (err) {
      toast.error(err.message);
      clearSelectedFile();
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
      const created = await uploadMediaInPaket(
        mapelId,
        paketId,
        selectedFile,
        cleanName,
        (pct) => setUploadProgress(pct)
      );
      setMediaList((prev) =>
        [...prev, created].sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || '')))
      );
      toast.success(`Media {${created.nama}} berhasil diupload.`);
      clearSelectedFile();
    } catch (error) {
      console.error('Gagal upload media quiz:', error);
      toast.error(
        formatQuizStorageError(error, formatQuizFirestoreError(error, 'Gagal mengupload media.'))
      );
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
      const nextName = await renameMediaInPaket(mapelId, paketId, renameTarget.id, renameValue);
      setMediaList((prev) =>
        prev
          .map((item) => (item.id === renameTarget.id ? { ...item, nama: nextName } : item))
          .sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || '')))
      );
      toast.success(`Nama media diubah menjadi {${nextName}}.`);
      setRenameTarget(null);
      setRenameValue('');
    } catch (error) {
      console.error('Gagal mengubah nama media quiz:', error);
      toast.error(formatQuizFirestoreError(error, 'Gagal mengubah nama media.'));
    } finally {
      setRenaming(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteMediaInPaket(mapelId, deleteTarget);
      setMediaList((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      toast.success(`Media {${deleteTarget.nama}} berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (error) {
      console.error('Gagal menghapus media quiz:', error);
      toast.error(formatQuizStorageError(error, 'Gagal menghapus media.'));
    } finally {
      setDeleting(false);
    }
  };

  const normalizedPreviewName = normalizeMediaNameKeepDotless(mediaName);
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
          <h1 className={styles.title}>Manajemen Media Paket Quiz</h1>
          <p className={styles.subtitle}>
            Folder Storage: quiz/{mapelId}/{paketId}/{'{file}'} · Ketik <code>{'{nama_media}'}</code> di dalam soal atau pembahasan
          </p>
        </div>
      </div>

      {loadError && <div className={styles.errorBanner}>{loadError}</div>}

      {/* Form Upload Media + Pratinjau Langsung */}
      <form className={styles.mediaUploadPanel} onSubmit={handleUpload}>
        <h2 className={styles.modalTitle}>Upload Media Baru</h2>
        <div className={styles.fieldRow}>
          <div className={styles.field}>
            <label htmlFor="quiz-media-file" className={styles.label}>
              Pilih File (JPG, PNG, WebP, GIF, MP4, WebM, OGG, MOV)
            </label>
            <input
              ref={fileInputRef}
              id="quiz-media-file"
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
            <label htmlFor="quiz-media-name" className={styles.label}>
              Nama Media (untuk pemanggilan di soal)
            </label>
            <input
              id="quiz-media-name"
              type="text"
              className={styles.input}
              placeholder="Contoh: diagram_segitiga"
              value={mediaName}
              onChange={(e) => setMediaName(e.target.value)}
              disabled={uploading}
              required
            />
            <span className={styles.pathMeta}>
              Kode di soal:{' '}
              <strong>{`{${normalizedPreviewName || 'nama_media'}}`}</strong>
            </span>
          </div>
        </div>

        {localPreviewUrl && (
          <div className={styles.mediaCard} style={{ maxWidth: 360 }}>
            <div className={styles.mediaThumb}>
              {selectedFileKind === 'video' ? (
                <video
                  src={localPreviewUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className={styles.mediaThumbEl}
                />
              ) : (
                <img
                  src={localPreviewUrl}
                  alt="Pratinjau media yang akan diupload"
                  className={styles.mediaThumbEl}
                />
              )}
            </div>
            <div className={styles.mediaBody}>
              <div className={styles.mediaMetaRow}>
                <span className={styles.mediaTypeLabel}>Pratinjau Sebelum Upload</span>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={clearSelectedFile}
                  disabled={uploading}
                >
                  Batalkan
                </button>
              </div>
            </div>
          </div>
        )}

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

      {/* Galeri Media Paket Quiz */}
      <section aria-label="Daftar media paket quiz">
        {loading ? (
          <div className={styles.panel}>
            <div className={styles.emptyState}>Memuat media paket quiz...</div>
          </div>
        ) : mediaList.length === 0 ? (
          <div className={styles.panel}>
            <div className={styles.emptyState}>
              Belum ada media di {paketLabel}. Upload foto, webp, atau video melalui form di atas.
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
              di dalam soal atau pembahasan.
            </p>
            <div className={styles.field}>
              <label htmlFor="quiz-rename-media-input" className={styles.label}>
                Nama Media
              </label>
              <input
                id="quiz-rename-media-input"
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
              Hapus media <strong>{`{${deleteTarget.nama}}`}</strong> dari Firebase Storage dan {paketLabel}?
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

export default QuizMediaPage;
