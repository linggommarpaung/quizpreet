// client/src/components/ui/MainLayout.jsx

import React, { Suspense, useRef, useEffect, useState, useCallback } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import styles from './MainLayout.module.css';
import OnboardingSurveyModal from './OnboardingSurveyModal';
import ConfirmExitModal from './ConfirmExitModal';
import DuelInviteModal from './DuelInviteModal';
import { useSocket } from '../../contexts/SocketContext';
import { useAuth } from '../../contexts/AuthContext';
import { useAppSettings } from '../../contexts/AppSettingsContext';
import { MaintenanceBanner } from './MaintenanceScreen';
import { cleanupStaleDuelRoomIfNeeded } from '../../services/duelRoomService';
import {
    FaHouse,
    FaBookOpen,
    FaHeart,
    FaUser,
    FaCircleQuestion
} from 'react-icons/fa6';

const NAV_ITEMS = [
    { key: 'home', path: '/dashboard', label: 'Utama', title: 'Dashboard Utama', icon: FaHouse },
    { key: 'materi', path: '/forum', label: 'Belajar', title: 'Belajar & Materi', icon: FaBookOpen },
    { key: 'forum', path: '/chat', label: 'Forum', title: 'Forum & Obrolan', icon: FaHeart },
    { key: 'quiz', path: '/quiz', label: 'Quiz', title: 'Quiz', icon: FaCircleQuestion },
    { key: 'profile', path: '/profile', label: 'Profil', title: 'Profil Saya', icon: FaUser }
];

const RouteInlineFallback = () => (
    <div className={styles.routeFallback} aria-live="polite" aria-label="Memuat halaman">
        <span className={styles.routeFallbackDot} />
        <span className={styles.routeFallbackDot} />
        <span className={styles.routeFallbackDot} />
    </div>
);

const MainLayout = ({ children }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const { totalUnreadCount = 0, chatNotifEnabled = false } = useSocket() || {};
    const { currentUser } = useAuth() || {};
    const { maintenanceMode } = useAppSettings() || {};
    const mainScrollRef = useRef(null);
    const exitGuardRef = useRef(null);
    const [hideBottomNav, setHideBottomNav] = useState(false);
    const [pendingNavPath, setPendingNavPath] = useState(null);
    const [exitPrompt, setExitPrompt] = useState(null);

    const setExitGuard = useCallback((guard) => {
        exitGuardRef.current = guard || null;
    }, []);

    useEffect(() => {
        if (mainScrollRef.current) {
            mainScrollRef.current.scrollTop = 0;
        }
        setHideBottomNav(false);
        exitGuardRef.current = null;
        setPendingNavPath(null);
        setExitPrompt(null);
        if (currentUser?.uid) {
            cleanupStaleDuelRoomIfNeeded(currentUser.uid, location.pathname);
        }
    }, [location.pathname, currentUser?.uid]);

    useEffect(() => {
        const handleOpenChatFromNotif = (event) => {
            const peerUid = event?.detail?.peerUid || '';
            if (location.pathname !== '/chat') {
                navigate('/chat', {
                    state: peerUid ? { openChatUserId: peerUid } : null,
                });
            }
        };
        window.addEventListener('qp-open-chat', handleOpenChatFromNotif);
        return () => window.removeEventListener('qp-open-chat', handleOpenChatFromNotif);
    }, [location.pathname, navigate]);

    const getActiveNav = () => {
        const path = location.pathname;
        if (path.includes('chat')) return 'forum';
        if (path.includes('forum') || path.includes('materi') || path.includes('belajar')) return 'materi';
        if (path.includes('quiz') || path.includes('contest')) return 'quiz';
        if (path.includes('profile')) return 'profile';
        return 'home';
    };

    const activeNav = getActiveNav();
    const activeIndex = Math.max(0, NAV_ITEMS.findIndex((item) => item.key === activeNav));

    const handleNavClick = (path) => {
        if (location.pathname === path) return;
        const guard = exitGuardRef.current;
        if (guard && guard.enabled) {
            setExitPrompt({
                title: guard.title || 'Keluar dari Halaman?',
                message: guard.message || 'Apakah Anda yakin ingin keluar sekarang?',
                confirmLabel: guard.confirmLabel || 'Ya, Keluar',
                cancelLabel: guard.cancelLabel || 'Batal',
            });
            setPendingNavPath(path);
            return;
        }
        navigate(path);
    };

    const handleConfirmLeave = () => {
        const target = pendingNavPath;
        exitGuardRef.current = null;
        setPendingNavPath(null);
        setExitPrompt(null);
        if (target) navigate(target);
    };

    const handleCancelLeave = () => {
        setPendingNavPath(null);
        setExitPrompt(null);
    };

    return (
        <div className={styles.qpDashboardContainer}>
            {maintenanceMode && currentUser?.role === 'admin' && (
                <MaintenanceBanner showManageButton />
            )}
            {/* --- MAIN CONTENT AREA (SCROLL BOUNDARY BERHENTI DI ATAS MENU BAR) --- */}
            <main ref={mainScrollRef} className={styles.mainContent}>
                <div key={activeNav} className={styles.pageStage}>
                    <Suspense fallback={<RouteInlineFallback />}>
                        {children ?? <Outlet context={{ setHideBottomNav, setExitGuard }} />}
                    </Suspense>
                </div>
            </main>

            {/* --- COMPACT FLOATING GLASS BOTTOM DOCK --- */}
            {!hideBottomNav && (
                <div className={styles.navContainerFixed}>
                    <nav
                        className={styles.qpBottomNavFloating}
                        aria-label="Navigasi utama"
                        style={{ '--active-idx': activeIndex, '--item-count': NAV_ITEMS.length }}
                    >
                        <div className={styles.glassActivePill} aria-hidden="true" />
                        {NAV_ITEMS.map((item) => {
                            const IconComponent = item.icon;
                            const isActive = activeNav === item.key;
                            const hasUnreadChat = item.key === 'forum' && totalUnreadCount > 0;
                            const showUnreadBadge = hasUnreadChat && chatNotifEnabled;
                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    className={`${styles.qpNavItem} ${isActive ? styles.active : ''}`}
                                    onClick={() => handleNavClick(item.path)}
                                    title={item.title}
                                    aria-label={
                                        showUnreadBadge
                                            ? `${item.title} (${totalUnreadCount} pesan belum dibaca)`
                                            : hasUnreadChat
                                              ? `${item.title} (ada pesan belum dibaca)`
                                              : item.title
                                    }
                                    aria-current={isActive ? 'page' : undefined}
                                >
                                    <span className={styles.navIconWrap}>
                                        <IconComponent
                                            className={`${styles.navIcon} ${
                                                showUnreadBadge
                                                    ? styles.loveVibrate
                                                    : hasUnreadChat
                                                      ? styles.loveUnreadStatic
                                                      : ''
                                            }`}
                                            aria-hidden="true"
                                        />
                                        {showUnreadBadge && (
                                            <span className={styles.navUnreadBadge} aria-hidden="true">
                                                {totalUnreadCount > 99 ? '99+' : totalUnreadCount}
                                            </span>
                                        )}
                                    </span>
                                    <span className={styles.navLabel}>{item.label}</span>
                                </button>
                            );
                        })}
                    </nav>
                </div>
            )}

            <ConfirmExitModal
                open={Boolean(pendingNavPath && exitPrompt)}
                title={exitPrompt?.title}
                message={exitPrompt?.message}
                confirmLabel={exitPrompt?.confirmLabel}
                cancelLabel={exitPrompt?.cancelLabel}
                onConfirm={handleConfirmLeave}
                onCancel={handleCancelLeave}
            />

            {/* --- OVERLAY SURVEI ONBOARDING (SETELAH DAFTAR) --- */}
            <OnboardingSurveyModal />

            {/* --- POP-UP UNDANGAN DUEL 1V1 REAL-TIME --- */}
            <DuelInviteModal />
        </div>
    );
};

export default MainLayout;
