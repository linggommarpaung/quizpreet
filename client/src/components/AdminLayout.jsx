// client/src/components/AdminLayout.jsx
// Shell Admin baru tanpa navbar lama: menggunakan tombol menu burger di kiri atas
// yang membuka drawer navigasi samping responsif.

import React, { useState, useEffect } from 'react';
import { Navigate, Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useAppSettings } from '../contexts/AppSettingsContext';
import { MaintenanceBanner } from './ui/MaintenanceScreen';
import ThemeSwitcher from './ThemeSwitcher';
import styles from './AdminLayout.module.css';
import {
  FaBars,
  FaXmark,
  FaChartColumn,
  FaUsers,
  FaBookOpen,
  FaCircleQuestion,
  FaGear,
  FaArrowLeft,
  FaRightFromBracket,
} from 'react-icons/fa6';

const ADMIN_MENU = [
  { to: '/admin', end: true, label: 'Ringkasan', icon: FaChartColumn },
  { to: '/admin/administrator', label: 'Pengguna', icon: FaUsers },
  { to: '/admin/materi', label: 'Materi', icon: FaBookOpen },
  { to: '/admin/quiz', label: 'Kuis', icon: FaCircleQuestion },
  { to: '/admin/setting', label: 'Pengaturan', icon: FaGear },
];

const getPageTitle = (pathname) => {
  if (pathname.startsWith('/admin/administrator')) return 'Manajemen Pengguna';
  if (pathname.startsWith('/admin/materi')) {
    if (pathname.endsWith('/baru')) return 'Materi Baru';
    if (pathname.endsWith('/media')) return 'Kelola Media';
    if (pathname.endsWith('/edit')) return 'Edit Materi';
    const segments = pathname.split('/').filter(Boolean);
    if (segments.length >= 4) return 'Isi Bab';
    return 'Kelola Materi';
  }
  if (pathname.startsWith('/admin/quiz')) {
    if (pathname.endsWith('/baru')) return 'Kuis Baru';
    if (pathname.endsWith('/media')) return 'Media Paket Quiz';
    if (pathname.endsWith('/edit')) return 'Edit Kuis';
    const segments = pathname.split('/').filter(Boolean);
    if (segments.length >= 4) return 'Isi Paket Quiz';
    return 'Kelola Quiz';
  }
  if (pathname.startsWith('/admin/setting')) return 'Pengaturan Aplikasi';
  return 'Ringkasan Admin';
};

const AdminLayout = () => {
  const { currentUser, loading, signOut } = useAuth();
  const { maintenanceMode } = useAppSettings() || {};
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Tutup drawer otomatis saat berpindah halaman
  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  // Tutup drawer atau modal logout dengan tombol Escape
  useEffect(() => {
    if (!drawerOpen && !showLogoutModal) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (showLogoutModal) {
          setShowLogoutModal(false);
        } else {
          setDrawerOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, showLogoutModal]);

  if (loading) {
    return (
      <div className={styles.authFallback}>
        Memeriksa akses admin...
      </div>
    );
  }

  if (!currentUser) {
    return <Navigate to="/auth" replace />;
  }

  if (currentUser.role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }

  const adminName = currentUser.username || currentUser.name || 'Admin';
  const adminInitial = adminName.charAt(0).toUpperCase();
  const pageTitle = getPageTitle(location.pathname);

  return (
    <div className={styles.shell}>
      {/* Top Bar Minimal: Menu Burger Kiri Atas + Judul + Tema */}
      <header className={styles.topBar}>
        <div className={styles.topBarLeft}>
          <button
            type="button"
            className={styles.burgerBtn}
            onClick={() => setDrawerOpen(true)}
            aria-label="Buka menu navigasi admin"
            aria-expanded={drawerOpen}
            aria-controls="admin-drawer"
          >
            <FaBars aria-hidden="true" />
          </button>
          <span className={styles.pageTitle}>{pageTitle}</span>
        </div>

        <div className={styles.topBarRight}>
          <ThemeSwitcher />
          <div className={styles.adminProfile} title={adminName}>
            <span className={styles.adminAvatar}>{adminInitial}</span>
            <span className={styles.adminName}>{adminName}</span>
          </div>
        </div>
      </header>

      {maintenanceMode && <MaintenanceBanner />}

      {/* Backdrop Overlay */}
      <div
        className={`${styles.backdrop} ${drawerOpen ? styles.backdropVisible : ''}`}
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
      />

      {/* Drawer Navigasi Samping */}
      <aside
        id="admin-drawer"
        className={`${styles.drawer} ${drawerOpen ? styles.drawerOpen : ''}`}
        aria-label="Menu navigasi admin"
        aria-hidden={!drawerOpen}
      >
        <div className={styles.drawerHeader}>
          <div className={styles.brandGroup}>
            <img
              src="/quizpride-icon.png"
              alt="QuizPride"
              className={styles.brandIcon}
            />
            <span className={styles.brandText}>QuizPride Admin</span>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={() => setDrawerOpen(false)}
            aria-label="Tutup menu navigasi admin"
          >
            <FaXmark aria-hidden="true" />
          </button>
        </div>

        <nav className={styles.drawerNav}>
          {ADMIN_MENU.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                }
              >
                <Icon className={styles.navIcon} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className={styles.drawerFooter}>
          <button
            type="button"
            className={styles.footerBtn}
            onClick={() => {
              setDrawerOpen(false);
              navigate('/dashboard');
            }}
          >
            <FaArrowLeft aria-hidden="true" />
            <span>Kembali ke Aplikasi</span>
          </button>
          <button
            type="button"
            className={`${styles.footerBtn} ${styles.logoutBtn}`}
            onClick={() => {
              setDrawerOpen(false);
              setShowLogoutModal(true);
            }}
          >
            <FaRightFromBracket aria-hidden="true" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Modal Konfirmasi Keluar */}
      {showLogoutModal && (
        <div
          className={styles.modalOverlay}
          onClick={() => setShowLogoutModal(false)}
          role="presentation"
        >
          <div
            className={styles.modalCard}
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-logout-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalIconWrap} aria-hidden="true">
              <FaRightFromBracket />
            </div>
            <h2 id="admin-logout-title" className={styles.modalTitle}>
              Konfirmasi Keluar
            </h2>
            <p className={styles.modalText}>
              Apakah Anda yakin ingin keluar dari akun admin ini?
            </p>
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.modalCancelBtn}
                onClick={() => setShowLogoutModal(false)}
              >
                Batal
              </button>
              <button
                type="button"
                className={styles.modalConfirmBtn}
                onClick={() => {
                  setShowLogoutModal(false);
                  signOut();
                }}
              >
                Ya, Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Konten Utama */}
      <main className={styles.mainContent}>
        <Outlet />
      </main>
    </div>
  );
};

export default AdminLayout;
