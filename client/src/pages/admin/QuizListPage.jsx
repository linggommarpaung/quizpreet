// client/src/pages/admin/QuizListPage.jsx
// Kelola daftar kuis & tryout berbasis data dummy lokal (tanpa Firestore).

import React, { useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import { FaPlus } from 'react-icons/fa6';
import { INITIAL_ADMIN_QUIZ, SUBJECT_OPTIONS } from '../../data/adminDummyData';
import styles from './AdminPages.module.css';

const QuizListPage = () => {
  const [quizzes, setQuizzes] = useState(INITIAL_ADMIN_QUIZ);
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('Semua');
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState(SUBJECT_OPTIONS[0]);
  const [newQuestions, setNewQuestions] = useState(20);

  const filteredQuizzes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return quizzes.filter((quiz) => {
      const matchSubject = subjectFilter === 'Semua' || quiz.subject === subjectFilter;
      const matchQuery = !q || quiz.title.toLowerCase().includes(q) || quiz.subject.toLowerCase().includes(q);
      return matchSubject && matchQuery;
    });
  }, [quizzes, search, subjectFilter]);

  const handleToggleStatus = (id) => {
    const target = quizzes.find((quiz) => quiz.id === id);
    if (!target) return;
    const nextStatus = target.status === 'Aktif' ? 'Draft' : 'Aktif';
    setQuizzes((prev) =>
      prev.map((quiz) => (quiz.id === id ? { ...quiz, status: nextStatus } : quiz))
    );
    toast.success(`Status kuis diubah ke ${nextStatus} (dummy).`);
  };

  const handleDelete = (id, title) => {
    setQuizzes((prev) => prev.filter((quiz) => quiz.id !== id));
    toast.success(`Kuis "${title}" dihapus dari daftar dummy.`);
  };

  const handleCreate = (e) => {
    e.preventDefault();
    const cleanTitle = newTitle.trim();
    if (!cleanTitle) {
      toast.error('Judul kuis wajib diisi.');
      return;
    }
    const created = {
      id: `q-${Date.now()}`,
      title: cleanTitle,
      subject: newSubject,
      questions: Math.max(1, Number(newQuestions) || 1),
      attempts: 0,
      avgScore: 0,
      status: 'Draft',
    };
    setQuizzes((prev) => [created, ...prev]);
    setNewTitle('');
    setNewQuestions(20);
    setShowAddModal(false);
    toast.success('Kuis baru ditambahkan (dummy).');
  };

  return (
    <div className={styles.page}>
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.title}>Kelola Kuis</h1>
          <p className={styles.subtitle}>
            Kelola paket soal dan simulasi ujian (data dummy sementara).
          </p>
        </div>
        <button type="button" className={styles.primaryBtn} onClick={() => setShowAddModal(true)}>
          <FaPlus aria-hidden="true" />
          <span>Tambah Kuis</span>
        </button>
      </div>

      <div className={styles.toolbar}>
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Cari judul kuis..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className={styles.select}
          style={{ width: 'auto', minWidth: 160 }}
          aria-label="Filter mata pelajaran"
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
        >
          <option value="Semua">Semua Mapel</option>
          {SUBJECT_OPTIONS.map((subj) => (
            <option key={subj} value={subj}>
              {subj}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.panel}>
        {filteredQuizzes.length === 0 ? (
          <div className={styles.emptyState}>Tidak ada kuis yang sesuai filter.</div>
        ) : (
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Kuis</th>
                  <th className={styles.numericCell}>Soal</th>
                  <th className={styles.numericCell}>Percobaan</th>
                  <th className={styles.numericCell}>Rata-rata</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredQuizzes.map((quiz) => (
                  <tr key={quiz.id}>
                    <td>
                      <div className={styles.primaryCell}>
                        <span className={styles.cellMain}>{quiz.title}</span>
                        <span className={styles.cellSub}>{quiz.subject}</span>
                      </div>
                    </td>
                    <td className={styles.numericCell}>{quiz.questions}</td>
                    <td className={styles.numericCell}>
                      {new Intl.NumberFormat('id-ID').format(quiz.attempts)}
                    </td>
                    <td className={styles.numericCell}>{quiz.avgScore}</td>
                    <td>{quiz.status}</td>
                    <td>
                      <div className={styles.actionsCell}>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() => handleToggleStatus(quiz.id)}
                        >
                          {quiz.status === 'Aktif' ? 'Jadikan Draft' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          onClick={() => handleDelete(quiz.id, quiz.title)}
                        >
                          Hapus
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

      {showAddModal && (
        <div className={styles.modalBackdrop} onClick={() => setShowAddModal(false)}>
          <form
            className={styles.modalCard}
            onSubmit={handleCreate}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className={styles.modalTitle}>Tambah Kuis Dummy</h2>
            <div className={styles.field}>
              <label htmlFor="quiz-title" className={styles.label}>
                Judul Kuis
              </label>
              <input
                id="quiz-title"
                className={styles.input}
                placeholder="Contoh: Tryout Fisika Dasar #2"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                required
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="quiz-subject" className={styles.label}>
                Mata Pelajaran
              </label>
              <select
                id="quiz-subject"
                className={styles.select}
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
              >
                {SUBJECT_OPTIONS.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="quiz-questions" className={styles.label}>
                Jumlah Soal
              </label>
              <input
                id="quiz-questions"
                type="number"
                min={1}
                className={styles.input}
                value={newQuestions}
                onChange={(e) => setNewQuestions(e.target.value)}
              />
            </div>
            <div className={styles.formActions}>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setShowAddModal(false)}
              >
                Batal
              </button>
              <button type="submit" className={styles.primaryBtn}>
                Simpan Kuis
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default QuizListPage;
