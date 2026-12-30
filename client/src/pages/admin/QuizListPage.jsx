// client/src/pages/admin/QuizListPage.jsx
// Daftar paket quiz per mata pelajaran dari Firestore: quiz/{mapelId}.paketList
// Klik "Buat Paket" untuk membuat paket quiz baru (Q1/Paket 1, dst.), klik kartu untuk mengelola kuis & media di dalamnya.

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaPlus, FaArrowRight, FaTrashCan, FaPhotoFilm } from 'react-icons/fa6';
import {
  ADMIN_LEVEL_OPTIONS,
  getAdminLevelLabel,
  normalizeAdminLevel,
} from '../../constants/learningLevel';
import {
  DEFAULT_MAPEL_LIST,
  fetchAllMapelPaket,
  createPaket,
  deletePaket,
  formatPaketLabel,
  formatPaketShortCode,
  formatQuizFirestoreError,
  sortPaketItems,
} from '../../services/quizAdminService';
import styles from './AdminPages.module.css';

const QuizListPage = () => {
  const navigate = useNavigate();
  const [paketItems, setPaketItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [mapelFilter, setMapelFilter] = useState('Semua');
  const [levelFilter, setLevelFilter] = useState('ALL');

  // State modal Buat Paket
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formMapel, setFormMapel] = useState(DEFAULT_MAPEL_LIST[0].id);
  const [formCustomMapel, setFormCustomMapel] = useState('');
  const [formNomor, setFormNomor] = useState('1');
  const [formJudul, setFormJudul] = useState('');
  const [formTingkat, setFormTingkat] = useState('semua');
  const [saving, setSaving] = useState(false);

  // State modal konfirmasi hapus paket
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadPaket = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const list = await fetchAllMapelPaket();
      setPaketItems(list);
    } catch (error) {
      console.error('Gagal memuat daftar paket quiz:', error);
      setLoadError(
        formatQuizFirestoreError(error, 'Gagal memuat daftar paket quiz dari Firestore.')
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPaket();
  }, [loadPaket]);

  const mapelOptions = useMemo(() => {
    const ids = new Set(DEFAULT_MAPEL_LIST.map((m) => m.id));
    paketItems.forEach((p) => ids.add(p.mapelId));
    return Array.from(ids);
  }, [paketItems]);

  const suggestNextNomor = useCallback(
    (targetMapelId, targetTingkat = 'semua') => {
      const cleanId = (targetMapelId || '').trim().toUpperCase();
      const cleanLevel = normalizeAdminLevel(targetTingkat);
      const maxNo = paketItems
        .filter(
          (p) =>
            p.mapelId === cleanId &&
            normalizeAdminLevel(p.tingkat) === cleanLevel
        )
        .reduce((max, p) => Math.max(max, Number(p.nomor) || 0), 0);
      return String(maxNo + 1);
    },
    [paketItems]
  );

  const openCreateModal = () => {
    const defaultMapel = mapelFilter !== 'Semua' ? mapelFilter : DEFAULT_MAPEL_LIST[0].id;
    const defaultLevel = levelFilter !== 'ALL' ? normalizeAdminLevel(levelFilter) : 'semua';
    const nextNomor = suggestNextNomor(defaultMapel, defaultLevel);
    setFormMapel(defaultMapel);
    setFormCustomMapel('');
    setFormTingkat(defaultLevel);
    setFormNomor(nextNomor);
    setFormJudul(`Paket ${nextNomor}`);
    setShowCreateModal(true);
  };

  const applySuggestedNomor = (nextNomor) => {
    setFormNomor(nextNomor);
    setFormJudul((prev) =>
      /^Paket\s+\d+$/i.test(prev.trim()) || !prev.trim() ? `Paket ${nextNomor}` : prev
    );
  };

  const handleMapelChange = (value) => {
    setFormMapel(value);
    if (value !== 'CUSTOM') {
      applySuggestedNomor(suggestNextNomor(value, formTingkat));
    } else {
      applySuggestedNomor(formCustomMapel ? suggestNextNomor(formCustomMapel, formTingkat) : '1');
    }
  };

  const handleTingkatChange = (value) => {
    const normalized = normalizeAdminLevel(value);
    setFormTingkat(normalized);
    const targetMapelId = formMapel === 'CUSTOM' ? formCustomMapel : formMapel;
    if (targetMapelId && targetMapelId.trim()) {
      applySuggestedNomor(suggestNextNomor(targetMapelId, normalized));
    } else {
      applySuggestedNomor('1');
    }
  };

  const handleCreatePaket = async (e) => {
    e.preventDefault();
    const targetMapelId = formMapel === 'CUSTOM' ? formCustomMapel : formMapel;
    if (!targetMapelId.trim()) {
      toast.error('Kode mata pelajaran wajib diisi.');
      return;
    }
    if (!formJudul.trim()) {
      toast.error('Nama atau judul paket quiz wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const created = await createPaket({
        mapelId: targetMapelId,
        judul: formJudul,
        nomor: formNomor,
        tingkat: formTingkat,
      });
      setPaketItems((prev) => sortPaketItems([...prev, created]));
      setShowCreateModal(false);
      toast.success(
        `${formatPaketLabel(created)} · ${getAdminLevelLabel(created.tingkat)} (${created.mapelId}) berhasil dibuat.`
      );
    } catch (error) {
      console.error('Gagal membuat paket quiz:', error);
      toast.error(formatQuizFirestoreError(error, 'Gagal membuat paket quiz.'));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeletePaket = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deletePaket(deleteTarget.mapelId, deleteTarget.id);
      setPaketItems((prev) =>
        prev.filter((p) => !(p.mapelId === deleteTarget.mapelId && p.id === deleteTarget.id))
      );
      toast.success(`${formatPaketLabel(deleteTarget)} (${deleteTarget.mapelId}) dihapus.`);
      setDeleteTarget(null);
    } catch (error) {
      console.error('Gagal menghapus paket quiz:', error);
      toast.error(formatQuizFirestoreError(error, 'Gagal menghapus paket quiz.'));
    } finally {
      setDeleting(false);
    }
  };

  const filteredPaket = useMemo(() => {
    const q = search.trim().toLowerCase();
    return paketItems.filter((item) => {
      const matchMapel = mapelFilter === 'Semua' || item.mapelId === mapelFilter;
      const itemLevel = String(item.tingkat || 'semua').toLowerCase();
      const matchLevel = levelFilter === 'ALL' || itemLevel === levelFilter;
      const matchQuery =
        !q ||
        item.judul.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        formatPaketShortCode(item).toLowerCase().includes(q) ||
        item.mapelId.toLowerCase().includes(q);
      return matchMapel && matchLevel && matchQuery;
    });
  }, [paketItems, search, mapelFilter, levelFilter]);

  const openPaketDetail = (mapelId, paketId) => {
    navigate(`/admin/quiz/${encodeURIComponent(mapelId)}/${encodeURIComponent(paketId)}`);
  };

  const openPaketMedia = (mapelId, paketId) => {
    navigate(`/admin/quiz/${encodeURIComponent(mapelId)}/${encodeURIComponent(paketId)}/media`);
  };

  return (
    <div className={styles.page}>
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.title}>Kelola Quiz</h1>
          <p className={styles.subtitle}>
            Pilih paket quiz untuk mengelola kumpulan soal dan media di dalamnya. Data tersimpan langsung di koleksi Firestore quiz.
          </p>
        </div>
        <button type="button" className={styles.primaryBtn} onClick={openCreateModal}>
          <FaPlus aria-hidden="true" />
          <span>Buat Paket</span>
        </button>
      </div>

      <div className={styles.toolbar}>
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Cari paket quiz, Q1, atau mapel..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className={styles.filterGroup} role="group" aria-label="Filter mata pelajaran">
          <button
            type="button"
            className={`${styles.filterBtn} ${mapelFilter === 'Semua' ? styles.filterBtnActive : ''}`}
            onClick={() => setMapelFilter('Semua')}
          >
            Semua
          </button>
          {mapelOptions.map((code) => (
            <button
              key={code}
              type="button"
              className={`${styles.filterBtn} ${mapelFilter === code ? styles.filterBtnActive : ''}`}
              onClick={() => setMapelFilter(code)}
            >
              {code}
            </button>
          ))}
        </div>
        <div className={styles.filterGroup} role="group" aria-label="Filter kategori jalur belajar">
          <button
            type="button"
            className={`${styles.filterBtn} ${levelFilter === 'ALL' ? styles.filterBtnActive : ''}`}
            onClick={() => setLevelFilter('ALL')}
          >
            Semua Kategori
          </button>
          {ADMIN_LEVEL_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`${styles.filterBtn} ${levelFilter === opt.id ? styles.filterBtnActive : ''}`}
              onClick={() => setLevelFilter(opt.id)}
            >
              {opt.id === 'semua' ? 'Umum' : opt.label.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      {loadError && <div className={styles.errorBanner}>{loadError}</div>}

      {loading ? (
        <div className={styles.panel}>
          <div className={styles.emptyState}>Memuat daftar paket quiz dari Firestore...</div>
        </div>
      ) : filteredPaket.length === 0 ? (
        <div className={styles.panel}>
          <div className={styles.emptyState}>
            Belum ada paket quiz yang tersedia. Klik tombol <strong>Buat Paket</strong> untuk menambahkan paket pertama (misalnya Q1 · Paket 1).
          </div>
        </div>
      ) : (
        <div className={styles.babGrid}>
          {filteredPaket.map((paket) => (
            <article key={`${paket.mapelId}-${paket.id}`} className={styles.babCard}>
              <button
                type="button"
                className={styles.babCardMain}
                onClick={() => openPaketDetail(paket.mapelId, paket.id)}
              >
                <span className={styles.babMetaLine}>
                  {paket.mapelId} · {formatPaketShortCode(paket)} · {formatPaketLabel(paket)} · {getAdminLevelLabel(paket.tingkat)}
                </span>
                <span className={styles.babTitle}>{paket.judul}</span>
              </button>

              <div className={styles.babFooter}>
                <button
                  type="button"
                  className={styles.babOpenBtn}
                  onClick={() => openPaketDetail(paket.mapelId, paket.id)}
                >
                  <span>Kelola Soal</span>
                  <FaArrowRight aria-hidden="true" />
                </button>
                <div className={styles.actionsCell}>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => openPaketMedia(paket.mapelId, paket.id)}
                    aria-label={`Tambah media ${formatPaketLabel(paket)} ${paket.mapelId}`}
                    title="Tambah & kelola media paket"
                  >
                    <FaPhotoFilm aria-hidden="true" />
                    <span>Media</span>
                  </button>
                  <button
                    type="button"
                    className={styles.dangerBtn}
                    onClick={() => setDeleteTarget(paket)}
                    aria-label={`Hapus ${formatPaketLabel(paket)} ${paket.mapelId}`}
                  >
                    <FaTrashCan aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Modal Buat Paket Quiz Baru */}
      {showCreateModal && (
        <div className={styles.modalBackdrop} onClick={() => !saving && setShowCreateModal(false)}>
          <form
            className={styles.modalCard}
            onSubmit={handleCreatePaket}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className={styles.modalTitle}>Buat Paket Quiz Baru</h2>

            <div className={styles.field}>
              <label htmlFor="paket-mapel" className={styles.label}>
                Mata Pelajaran
              </label>
              <select
                id="paket-mapel"
                className={styles.select}
                value={formMapel}
                onChange={(e) => handleMapelChange(e.target.value)}
                disabled={saving}
              >
                {DEFAULT_MAPEL_LIST.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} — {m.nama}
                  </option>
                ))}
                <option value="CUSTOM">Kode Mapel Lainnya...</option>
              </select>
            </div>

            {formMapel === 'CUSTOM' && (
              <div className={styles.field}>
                <label htmlFor="paket-custom-mapel" className={styles.label}>
                  Kode Mapel (mis. FIS, KIM, BIO)
                </label>
                <input
                  id="paket-custom-mapel"
                  className={styles.input}
                  placeholder="FIS"
                  value={formCustomMapel}
                  onChange={(e) => {
                    const upper = e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
                    setFormCustomMapel(upper);
                    if (upper) applySuggestedNomor(suggestNextNomor(upper, formTingkat));
                  }}
                  disabled={saving}
                  required
                />
              </div>
            )}

            <div className={styles.field}>
              <label htmlFor="paket-nomor" className={styles.label}>
                Nomor Paket (Q{formNomor || '1'})
              </label>
              <input
                id="paket-nomor"
                type="number"
                min={1}
                className={styles.input}
                value={formNomor}
                onChange={(e) => setFormNomor(e.target.value)}
                disabled={saving}
                required
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="paket-judul" className={styles.label}>
                Nama / Judul Paket Quiz
              </label>
              <input
                id="paket-judul"
                className={styles.input}
                placeholder="Contoh: Paket 1 — Aljabar Dasar"
                value={formJudul}
                onChange={(e) => setFormJudul(e.target.value)}
                disabled={saving}
                required
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="paket-tingkat" className={styles.label}>
                Kategori Jalur Belajar
              </label>
              <select
                id="paket-tingkat"
                className={styles.select}
                value={formTingkat}
                onChange={(e) => handleTingkatChange(e.target.value)}
                disabled={saving}
              >
                {ADMIN_LEVEL_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.pathMeta}>
              Path Firestore: quiz/{formMapel === 'CUSTOM' ? formCustomMapel || 'MAPEL' : formMapel}/{normalizeAdminLevel(formTingkat)} paket {formNomor || '1'}
            </div>

            <div className={styles.formActions}>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setShowCreateModal(false)}
                disabled={saving}
              >
                Batal
              </button>
              <button type="submit" className={styles.primaryBtn} disabled={saving}>
                {saving ? 'Menyimpan...' : 'Buat Paket'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Paket Quiz */}
      {deleteTarget && (
        <div
          className={styles.modalBackdrop}
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <h2 className={styles.modalTitle}>Hapus Paket Quiz</h2>
            <p className={styles.modalCopy}>
              Hapus{' '}
              <strong>
                {deleteTarget.mapelId} · {formatPaketShortCode(deleteTarget)} ({deleteTarget.judul})
              </strong>{' '}
              beserta seluruh kuis dan media di dalamnya dari Firestore?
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
                onClick={handleConfirmDeletePaket}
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

export default QuizListPage;
