// client/src/pages/admin/AdministratorPage.jsx
// Manajemen pengguna & role admin yang tersinkronisasi langsung dengan Firestore `users`.

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  FaArrowsRotate,
  FaShieldHalved,
  FaUser,
  FaTrashCan,
  FaUserGear,
} from 'react-icons/fa6';
import { useAuth } from '../../contexts/AuthContext';
import {
  fetchAllUsers,
  computeUsersSummary,
  updateUserRole,
  deleteUserDocument,
  formatUserFirestoreError,
} from '../../services/userAdminService';
import styles from './AdminPages.module.css';

const ROLE_FILTERS = ['Semua', 'admin', 'regular'];

const getInitials = (name, username) => {
  const source = String(name || username || 'P').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
};

const UserAvatar = ({ user }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(user.photoURL) && !imgFailed;

  return (
    <span className={styles.userAvatarWrap}>
      {showImage ? (
        <img
          src={user.photoURL}
          alt={user.name}
          className={styles.userAvatarImg}
          onError={() => setImgFailed(true)}
          loading="lazy"
        />
      ) : (
        getInitials(user.name, user.username)
      )}
      {user.isOnline && (
        <span className={styles.userOnlineDot} title="Sedang online" aria-label="Online" />
      )}
    </span>
  );
};

const AdministratorPage = () => {
  const { currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('Semua');
  const [busyUserId, setBusyUserId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadUsers = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const list = await fetchAllUsers();
      setUsers(list);
    } catch (err) {
      console.error('Gagal memuat pengguna dari Firestore:', err);
      setError(formatUserFirestoreError(err, 'Gagal memuat daftar pengguna dari Firestore.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const summary = useMemo(() => computeUsersSummary(users), [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const matchRole = roleFilter === 'Semua' || u.role === roleFilter;
      const matchQuery =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q);
      return matchRole && matchQuery;
    });
  }, [users, search, roleFilter]);

  const handleToggleRole = async (target) => {
    if (!target || target.id === currentUser?.uid) return;
    const nextRole = target.role === 'admin' ? 'regular' : 'admin';

    setBusyUserId(target.id);
    try {
      await updateUserRole(target.id, nextRole);
      setUsers((prev) =>
        prev.map((u) => (u.id === target.id ? { ...u, role: nextRole } : u))
      );
      toast.success(`Role ${target.username} diperbarui menjadi ${nextRole}.`);
    } catch (err) {
      console.error('Gagal mengubah role pengguna:', err);
      toast.error(formatUserFirestoreError(err, 'Gagal memperbarui role pengguna.'));
    } finally {
      setBusyUserId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleteTarget.id === currentUser?.uid) return;
    const targetId = deleteTarget.id;
    const targetName = deleteTarget.username;

    setDeleting(true);
    try {
      await deleteUserDocument(targetId);
      setUsers((prev) => prev.filter((u) => u.id !== targetId));
      setDeleteTarget(null);
      toast.success(`Data pengguna ${targetName} berhasil dihapus dari Firestore.`);
    } catch (err) {
      console.error('Gagal menghapus data pengguna:', err);
      toast.error(formatUserFirestoreError(err, 'Gagal menghapus data pengguna.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.title}>Manajemen Pengguna</h1>
          <p className={styles.subtitle}>
            Tersinkronisasi langsung dengan koleksi Firestore <code>users</code>.
          </p>
          {!loading && !error && (
            <div className={styles.userStatsLine} style={{ marginTop: 8 }}>
              <span>{summary.totalUsers} total pengguna</span>
              <span aria-hidden="true">·</span>
              <span>{summary.adminCount} admin</span>
              <span aria-hidden="true">·</span>
              <span>{summary.onlineUsers} online</span>
            </div>
          )}
        </div>

        <button
          type="button"
          className={styles.secondaryBtn}
          onClick={() => loadUsers({ silent: true })}
          disabled={loading || refreshing}
        >
          <FaArrowsRotate className={refreshing ? styles.spinIcon : undefined} aria-hidden="true" />
          <span>{refreshing ? 'Menyinkronkan...' : 'Muat Ulang'}</span>
        </button>
      </div>

      {error && (
        <div className={styles.errorBanner} role="alert">
          {error}
        </div>
      )}

      <div className={styles.toolbar}>
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Cari nama, username, email, atau UID..."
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
              {role === 'Semua'
                ? `Semua (${summary.totalUsers})`
                : role === 'admin'
                  ? `Admin (${summary.adminCount})`
                  : `Regular (${summary.regularCount})`}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.panel}>
        {loading ? (
          <div className={styles.emptyState}>Memuat daftar pengguna dari Firestore...</div>
        ) : filteredUsers.length === 0 ? (
          <div className={styles.emptyState}>
            {users.length === 0
              ? 'Belum ada pengguna terdaftar di koleksi users Firestore.'
              : 'Tidak ada pengguna yang cocok dengan filter.'}
          </div>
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
                {filteredUsers.map((user) => {
                  const isSelf = Boolean(currentUser?.uid) && user.id === currentUser.uid;
                  const isBusy = busyUserId === user.id;
                  return (
                    <tr key={user.id}>
                      <td>
                        <div className={styles.userIdentityCell}>
                          <UserAvatar user={user} />
                          <div className={styles.primaryCell}>
                            <span className={styles.userNameLine}>
                              <span className={styles.cellMain}>{user.username}</span>
                              {isSelf && <span className={styles.selfTag}>Akun Anda</span>}
                            </span>
                            <span className={styles.cellSub}>
                              {user.name}
                              {user.email ? ` · ${user.email}` : ''}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>
                        {user.role === 'admin' ? (
                          <span className={styles.roleBadgeAdmin}>
                            <FaShieldHalved aria-hidden="true" />
                            <span>Admin</span>
                          </span>
                        ) : (
                          <span className={styles.roleBadgeRegular}>
                            <FaUser aria-hidden="true" />
                            <span>Regular</span>
                          </span>
                        )}
                      </td>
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
                            onClick={() => handleToggleRole(user)}
                            disabled={isSelf || isBusy}
                            title={
                              isSelf
                                ? 'Tidak dapat mengubah role akun sendiri'
                                : undefined
                            }
                          >
                            <FaUserGear aria-hidden="true" />
                            <span>
                              {isBusy
                                ? 'Menyimpan...'
                                : user.role === 'admin'
                                  ? 'Jadikan Regular'
                                  : 'Jadikan Admin'}
                            </span>
                          </button>
                          <button
                            type="button"
                            className={styles.dangerBtn}
                            onClick={() => setDeleteTarget(user)}
                            disabled={isSelf || isBusy}
                            title={
                              isSelf
                                ? 'Tidak dapat menghapus akun sendiri dari halaman ini'
                                : 'Hapus dokumen pengguna'
                            }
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

      {/* Modal Konfirmasi Hapus Pengguna */}
      {deleteTarget && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-user-modal-title"
          onClick={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        >
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <h2 id="delete-user-modal-title" className={styles.modalTitle}>
              Hapus Data Pengguna?
            </h2>
            <p className={styles.modalBodyText}>
              Dokumen Firestore milik <strong>{deleteTarget.username}</strong>
              {deleteTarget.email ? ` (${deleteTarget.email})` : ''} akan dihapus permanen.
              Tindakan ini hanya menghapus profil di koleksi <code>users</code> (tidak menghapus akun login Firebase Auth).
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
                className={styles.dangerSolidBtn}
                onClick={handleConfirmDelete}
                disabled={deleting}
              >
                <FaTrashCan aria-hidden="true" />
                <span>{deleting ? 'Menghapus...' : 'Ya, Hapus'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdministratorPage;
