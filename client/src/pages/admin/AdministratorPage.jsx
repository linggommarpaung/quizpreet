// client/src/pages/admin/AdministratorPage.jsx
// Manajemen pengguna & role admin berbasis data dummy lokal (tanpa Firestore).

import React, { useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import { INITIAL_ADMIN_USERS } from '../../data/adminDummyData';
import styles from './AdminPages.module.css';

const ROLE_FILTERS = ['Semua', 'admin', 'regular'];

const AdministratorPage = () => {
  const [users, setUsers] = useState(INITIAL_ADMIN_USERS);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('Semua');

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const matchRole = roleFilter === 'Semua' || u.role === roleFilter;
      const matchQuery =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q);
      return matchRole && matchQuery;
    });
  }, [users, search, roleFilter]);

  const handleToggleRole = (id) => {
    const target = users.find((u) => u.id === id);
    if (!target) return;
    const nextRole = target.role === 'admin' ? 'regular' : 'admin';
    setUsers((prev) =>
      prev.map((u) => (u.id === id ? { ...u, role: nextRole } : u))
    );
    toast.success(`Role ${target.username} diubah ke ${nextRole} (dummy).`);
  };

  const handleDelete = (id, username) => {
    setUsers((prev) => prev.filter((u) => u.id !== id));
    toast.success(`Pengguna ${username} dihapus dari daftar dummy.`);
  };

  return (
    <div className={styles.page}>
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.title}>Manajemen Pengguna</h1>
          <p className={styles.subtitle}>
            Kelola daftar pengguna dan hak akses admin (data dummy sementara).
          </p>
        </div>
      </div>

      <div className={styles.toolbar}>
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Cari nama, username, atau email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className={styles.filterGroup} role="group" aria-label="Filter role">
          {ROLE_FILTERS.map((role) => (
            <button
              key={role}
              type="button"
              className={`${styles.filterBtn} ${roleFilter === role ? styles.filterBtnActive : ''}`}
              onClick={() => setRoleFilter(role)}
            >
              {role === 'Semua' ? 'Semua' : role === 'admin' ? 'Admin' : 'Regular'}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.panel}>
        {filteredUsers.length === 0 ? (
          <div className={styles.emptyState}>Tidak ada pengguna yang cocok dengan filter.</div>
        ) : (
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Pengguna</th>
                  <th>Role</th>
                  <th className={styles.numericCell}>Level</th>
                  <th className={styles.numericCell}>Skor</th>
                  <th>Bergabung</th>
                  <th style={{ textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <div className={styles.primaryCell}>
                        <span className={styles.cellMain}>{user.username}</span>
                        <span className={styles.cellSub}>
                          {user.name} · {user.email}
                        </span>
                      </div>
                    </td>
                    <td>{user.role === 'admin' ? 'Admin' : 'Regular'}</td>
                    <td className={styles.numericCell}>{user.level}</td>
                    <td className={styles.numericCell}>
                      {new Intl.NumberFormat('id-ID').format(user.score)}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{user.joinedAt}</td>
                    <td>
                      <div className={styles.actionsCell}>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() => handleToggleRole(user.id)}
                        >
                          {user.role === 'admin' ? 'Jadikan Regular' : 'Jadikan Admin'}
                        </button>
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          onClick={() => handleDelete(user.id, user.username)}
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
    </div>
  );
};

export default AdministratorPage;
