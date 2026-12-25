// client/src/components/ui/MainLayout.jsx

import React, { Suspense, useRef, useEffect, useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import styles from './MainLayout.module.css';
import OnboardingSurveyModal from './OnboardingSurveyModal';
import {
    FaHouse,
    FaBookOpen,
    FaAward,
    FaUser,
    FaCircleQuestion
} from 'react-icons/fa6';

const NAV_ITEMS = [
    { key: 'home', path: '/dashboard', label: 'Utama', title: 'Dashboard Utama', icon: FaHouse },
    { key: 'forum', path: '/forum', label: 'Materi', title: 'Materi & Forum', icon: FaBookOpen },
    { key: 'leaderboard', path: '/leaderboard', label: 'Peringkat', title: 'Papan Peringkat', icon: FaAward },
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
    const mainScrollRef = useRef(null);
    const [hideBottomNav, setHideBottomNav] = useState(false);

    useEffect(() => {
        if (mainScrollRef.current) {
            mainScrollRef.current.scrollTop = 0;
        }
        setHideBottomNav(false);
    }, [location.pathname]);

    const getActiveNav = () => {
        const path = location.pathname;
        if (path.includes('forum')) return 'forum';
        if (path.includes('leaderboard')) return 'leaderboard';
        if (path.includes('quiz') || path.includes('contest')) return 'quiz';
        if (path.includes('profile')) return 'profile';
        return 'home';
    };

    const activeNav = getActiveNav();
    const activeIndex = Math.max(0, NAV_ITEMS.findIndex((item) => item.key === activeNav));

    const handleNavClick = (path) => {
        if (location.pathname === path) return;
        navigate(path);
    };

    return (
        <div className={styles.qpDashboardContainer}>
            {/* --- MAIN CONTENT AREA (SCROLL BOUNDARY BERHENTI DI ATAS MENU BAR) --- */}
            <main ref={mainScrollRef} className={styles.mainContent}>
                <div key={activeNav} className={styles.pageStage}>
                    <Suspense fallback={<RouteInlineFallback />}>
                        {children ?? <Outlet context={{ setHideBottomNav }} />}
                    </Suspense>
                </div>
            </main>

            {/* --- iPHONE LIQUID GLASS FLOATING BOTTOM NAVIGATION BAR --- */}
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
                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    className={`${styles.qpNavItem} ${isActive ? styles.active : ''}`}
                                    onClick={() => handleNavClick(item.path)}
                                    title={item.title}
                                    aria-current={isActive ? 'page' : undefined}
                                >
                                    <IconComponent className={styles.navIcon} aria-hidden="true" />
                                    <span className={styles.navLabel}>{item.label}</span>
                                </button>
                            );
                        })}
                    </nav>
                </div>
            )}

            {/* --- OVERLAY SURVEI ONBOARDING (SETELAH DAFTAR) --- */}
            <OnboardingSurveyModal />
        </div>
    );
};

export default MainLayout;
