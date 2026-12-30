// client/src/pages/admin/MateriListPage.jsx
// Daftar bab per mata pelajaran dari Firestore: materi/{mapelId}.babList
// Klik "Buat Bab" untuk membuka modal pembuatan bab baru, klik kartu bab untuk masuk & mengelola materinya.

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaPlus, FaArrowRight, FaTrashCan } from 'react-icons/fa6';
import {
  ADMIN_LEVEL_OPTIONS,
  getAdminLevelLabel,
  normalizeAdminLevel,
} from '../../constants/learningLevel';
import {
  DEFAULT_MAPEL_LIST,
  fetchAllMapelBab,
  createBab,
  deleteBab,
  formatFirestoreError,
  sortBabItems,
} from '../../services/materiAdminService';
import styles from './AdminPages.module.css';

const MateriListPage = () => {
  const navigate = useNavigate();
  const [babItems, setBabItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [mapelFilter, setMapelFilter] = useState('Semua');
  const [levelFilter, setLevelFilter] = useState('ALL');

  // State modal Buat Bab
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formMapel, setFormMapel] = useState(DEFAULT_MAPEL_LIST[0].id);
  const [formCustomMapel, setFormCustomMapel] = useState('');
  const [formNomor, setFormNomor] = useState('1');
  const [formJudul, setFormJudul] = useState('');
  const [formTingkat, setFormTingkat] = useState('semua');
  const [saving, setSaving] = useState(false);

  // State modal konfirmasi hapus bab
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadBab = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const list = await fetchAllMapelBab();
      setBabItems(list);
    } catch (error) {
      console.error('Gagal memuat daftar bab:', error);
      setLoadError(formatFirestoreError(error, 'Gagal memuat daftar bab dari Firestore.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBab();
  }, [loadBab]);

  // Daftar kode mapel untuk filter (default + mapel kustom yang sudah ada di Firestore)
  const mapelOptions = useMemo(() => {
    const ids = new Set(DEFAULT_MAPEL_LIST.map((m) => m.id));
    babItems.forEach((b) => ids.add(b.mapelId));
    return Array.from(ids);
  }, [babItems]);

  // Hitung saran nomor bab berikutnya berdasarkan mapel DAN kategori yang dipilih di modal
  const suggestNextNomor = useCallback(
    (targetMapelId, targetTingkat = 'semua') => {
      const cleanId = (targetMapelId || '').trim().toUpperCase();
      const cleanLevel = normalizeAdminLevel(targetTingkat);
      const maxNo = babItems
        .filter(
          (b) =>
            b.mapelId === cleanId &&
            normalizeAdminLevel(b.tingkat) === cleanLevel
        )
        .reduce((max, b) => Math.max(max, Number(b.nomor) || 0), 0);
      return String(maxNo + 1);
    },
    [babItems]
  );

  const openCreateModal = () => {
    const defaultMapel = mapelFilter !== 'Semua' ? mapelFilter : DEFAULT_MAPEL_LIST[0].id;
    const defaultLevel = levelFilter !== 'ALL' ? normalizeAdminLevel(levelFilter) : 'semua';
    setFormMapel(defaultMapel);
    setFormCustomMapel('');
    setFormJudul('');
    setFormTingkat(defaultLevel);
    setFormNomor(suggestNextNomor(defaultMapel, defaultLevel));
    setShowCreateModal(true);
  };

  const handleMapelChange = (value) => {
    setFormMapel(value);
    if (value !== 'CUSTOM') {
      setFormNomor(suggestNextNomor(value, formTingkat));
    } else {
      setFormNomor(formCustomMapel ? suggestNextNomor(formCustomMapel, formTingkat) : '1');
    }
  };

  const handleTingkatChange = (value) => {
    const normalized = normalizeAdminLevel(value);
    setFormTingkat(normalized);
    const targetMapelId = formMapel === 'CUSTOM' ? formCustomMapel : formMapel;
    if (targetMapelId && targetMapelId.trim()) {
      setFormNomor(suggestNextNomor(targetMapelId, normalized));
    } else {
      setFormNomor('1');
    }
  };

  const handleCreateBab = async (e) => {
    e.preventDefault();
    const targetMapelId = formMapel === 'CUSTOM' ? formCustomMapel : formMapel;
    if (!targetMapelId.trim()) {
      toast.error('Kode mata pelajaran wajib diisi.');
      return;
    }
    if (!formJudul.trim()) {
      toast.error('Nama atau judul bab wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const created = await createBab({
        mapelId: targetMapelId,
        judul: formJudul,
        nomor: formNomor,
        tingkat: formTingkat,
      });
      setBabItems((prev) => sortBabItems([...prev, created]));
      setShowCreateModal(false);
      toast.success(`Bab ${created.nomor} · ${getAdminLevelLabel(created.tingkat)} (${created.mapelId}) berhasil dibuat.`);
    } catch (error) {
      console.error('Gagal membuat bab:', error);
      toast.error(formatFirestoreError(error, 'Gagal membuat bab.'));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeleteBab = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteBab(deleteTarget.mapelId, deleteTarget.id);
      setBabItems((prev) =>
        prev.filter((b) => !(b.mapelId === deleteTarget.mapelId && b.id === deleteTarget.id))
      );
      toast.success(`${deleteTarget.id} (${deleteTarget.mapelId}) dihapus.`);
      setDeleteTarget(null);
    } catch (error) {
      console.error('Gagal menghapus bab:', error);
      toast.error(formatFirestoreError(error, 'Gagal menghapus bab.'));
    } finally {
      setDeleting(false);
    }
  };

  const filteredBab = useMemo(() => {
    const q = search.trim().toLowerCase();
    return babItems.filter((item) => {
      const matchMapel = mapelFilter === 'Semua' || item.mapelId === mapelFilter;
      const itemLevel = String(item.tingkat || 'semua').toLowerCase();
      const matchLevel = levelFilter === 'ALL' || itemLevel === levelFilter;
      const matchQuery =
        !q ||
        item.judul.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.mapelId.toLowerCase().includes(q);
      return matchMapel && matchLevel && matchQuery;
    });
  }, [babItems, search, mapelFilter, levelFilter]);

  const openBabDetail = (mapelId, babId) => {
    navigate(`/admin/materi/${encodeURIComponent(mapelId)}/${encodeURIComponent(babId)}`);
  };

  return (
    <div className={styles.page}>
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.title}>Kelola Materi</h1>
          <p className={styles.subtitle}>
            Pilih bab untuk mengelola daftar materi di dalamnya. Data tersimpan langsung di Firestore.
          </p>
        </div>
        <button type="button" className={styles.primaryBtn} onClick={openCreateModal}>
          <FaPlus aria-hidden="true" />
          <span>Buat Bab</span>
        </button>
      </div>

      <div className={styles.toolbar}>
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Cari judul bab atau mapel..."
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
          <div className={styles.emptyState}>Memuat daftar bab dari Firestore...</div>
        </div>
      ) : filteredBab.length === 0 ? (
        <div className={styles.panel}>
          <div className={styles.emptyState}>
            Belum ada bab yang tersedia. Klik tombol <strong>Buat Bab</strong> untuk menambahkan bab pertama.
          </div>
        </div>
      ) : (
        <div className={styles.babGrid}>
          {filteredBab.map((bab) => (
            <article key={`${bab.mapelId}-${bab.id}`} className={styles.babCard}>
              <button
                type="button"
                className={styles.babCardMain}
                onClick={() => openBabDetail(bab.mapelId, bab.id)}
              >
                <span className={styles.babMetaLine}>
                  {bab.mapelId} · Bab {bab.nomor} · {getAdminLevelLabel(bab.tingkat)}
                </span>
                <span className={styles.babTitle}>{bab.judul}</span>
              </button>

              <div className={styles.babFooter}>
                <button
                  type="button"
                  className={styles.babOpenBtn}
                  onClick={() => openBabDetail(bab.mapelId, bab.id)}
                >
                  <span>Kelola Materi</span>
                  <FaArrowRight aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={styles.dangerBtn}
                  onClick={() => setDeleteTarget(bab)}
                  aria-label={`Hapus ${bab.id} ${bab.mapelId}`}
                >
                  <FaTrashCan aria-hidden="true" />
                  <span>Hapus</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Modal Buat Bab Baru */}
      {showCreateModal && (
        <div className={styles.modalBackdrop} onClick={() => !saving && setShowCreateModal(false)}>
          <form
            className={styles.modalCard}
            onSubmit={handleCreateBab}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className={styles.modalTitle}>Buat Bab Baru</h2>

            <div className={styles.field}>
              <label htmlFor="bab-mapel" className={styles.label}>
                Mata Pelajaran
              </label>
              <select
                id="bab-mapel"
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
                <label htmlFor="bab-custom-mapel" className={styles.label}>
                  Kode Mapel (mis. FIS, KIM, BIO)
                </label>
                <input
                  id="bab-custom-mapel"
                  className={styles.input}
                  placeholder="FIS"
                  value={formCustomMapel}
                  onChange={(e) => {
                    const upper = e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
                    setFormCustomMapel(upper);
                    if (upper) setFormNomor(suggestNextNomor(upper, formTingkat));
                  }}
                  disabled={saving}
                  required
                />
              </div>
            )}

            <div className={styles.field}>
              <label htmlFor="bab-nomor" className={styles.label}>
                Nomor Bab
              </label>
              <input
                id="bab-nomor"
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
              <label htmlFor="bab-judul" className={styles.label}>
                Nama / Judul Bab
              </label>
              <input
                id="bab-judul"
                className={styles.input}
                placeholder="Contoh: Aljabar Linear & Persamaan"
                value={formJudul}
                onChange={(e) => setFormJudul(e.target.value)}
                disabled={saving}
                required
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="bab-tingkat" className={styles.label}>
                Kategori Jalur Belajar
              </label>
              <select
                id="bab-tingkat"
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
              Path Firestore: materi/{(formMapel === 'CUSTOM' ? formCustomMapel || 'MAPEL' : formMapel)}/{normalizeAdminLevel(formTingkat)} bab {formNomor || '1'}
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
                {saving ? 'Menyimpan...' : 'Buat Bab'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Bab */}
      {deleteTarget && (
        <div
          className={styles.modalBackdrop}
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <h2 className={styles.modalTitle}>Hapus Bab</h2>
            <p className={styles.modalCopy}>
              Hapus <strong>{deleteTarget.mapelId} · {deleteTarget.id} ({deleteTarget.judul})</strong> beserta seluruh materi di dalamnya dari Firestore?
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
                onClick={handleConfirmDeleteBab}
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

export default MateriListPage;
