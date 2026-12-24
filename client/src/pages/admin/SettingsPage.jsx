// client/src/pages/admin/SettingsPage.jsx
// Pengaturan aplikasi berbasis state dummy lokal (tanpa Firestore).

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { INITIAL_APP_SETTINGS } from '../../data/adminDummyData';
import styles from './AdminPages.module.css';

const SettingsPage = () => {
  const [form, setForm] = useState(INITIAL_APP_SETTINGS);

  const handleChange = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.appName.trim()) {
      toast.error('Nama aplikasi tidak boleh kosong.');
      return;
    }
    toast.success('Pengaturan disimpan sementara (mode dummy).');
  };

  const handleReset = () => {
    setForm(INITIAL_APP_SETTINGS);
    toast.success('Pengaturan dikembalikan ke default.');
  };

  return (
    <div className={styles.page}>
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.title}>Pengaturan Aplikasi</h1>
          <p className={styles.subtitle}>
            Konfigurasi umum QuizPride (mode dummy sementara, belum terhubung ke Firestore).
          </p>
        </div>
      </div>

      <form className={styles.formPanel} onSubmit={handleSubmit}>
        <div className={styles.field}>
          <label htmlFor="setting-app-name" className={styles.label}>
            Nama Aplikasi
          </label>
          <input
            id="setting-app-name"
            className={styles.input}
            value={form.appName}
            onChange={(e) => handleChange('appName', e.target.value)}
            required
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="setting-tagline" className={styles.label}>
            Tagline
          </label>
          <input
            id="setting-tagline"
            className={styles.input}
            value={form.tagline}
            onChange={(e) => handleChange('tagline', e.target.value)}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="setting-email" className={styles.label}>
            Email Dukungan
          </label>
          <input
            id="setting-email"
            type="email"
            className={styles.input}
            value={form.supportEmail}
            onChange={(e) => handleChange('supportEmail', e.target.value)}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="setting-xp" className={styles.label}>
            Target XP Harian
          </label>
          <input
            id="setting-xp"
            type="number"
            min={50}
            step={10}
            className={styles.input}
            value={form.dailyXpTarget}
            onChange={(e) => handleChange('dailyXpTarget', Number(e.target.value) || 0)}
          />
        </div>

        <div className={styles.formActions}>
          <button type="button" className={styles.secondaryBtn} onClick={handleReset}>
            Reset Default
          </button>
          <button type="submit" className={styles.primaryBtn}>
            Simpan Pengaturan
          </button>
        </div>
      </form>
    </div>
  );
};

export default SettingsPage;
