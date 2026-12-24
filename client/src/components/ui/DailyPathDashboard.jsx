// client/src/components/ui/DailyPathDashboard.jsx

import React, { useState, useEffect, useCallback, useRef, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import SoundContext from '../../contexts/SoundContext';
import { getAllDailyPaths, getUserProgress } from '../../services/firestoreService';
import { readSessionCache, writeSessionCache } from '../../utils/cache';
import ThemeSwitcher from '../ThemeSwitcher';
import styles from './DailyPathDashboard.module.css';
import {
    FaStar,
    FaChartLine,
    FaCoins,
    FaChevronRight,
    FaUsers,
    FaUser,
    FaBookOpen,
    FaGear,
    FaRightFromBracket,
    FaVolumeHigh,
    FaVolumeXmark
} from 'react-icons/fa6';
import { toast } from 'react-hot-toast';

const DailyPathDashboard = () => {
    const { currentUser, loading: authLoading, getLeaderboardData, signOut } = useAuth();
    const { soundEnabled, toggleSound, soundVolume, setSoundVolume, playClick } = useContext(SoundContext);
    const navigate = useNavigate();
    const carouselRef = useRef(null);
    const settingsRef = useRef(null);

    const [showInfoModal, setShowInfoModal] = useState(false);
    const [activeSlide, setActiveSlide] = useState(0);
    const [isCarouselInteracting, setIsCarouselInteracting] = useState(false);
    const [showSettingsDropdown, setShowSettingsDropdown] = useState(false);
    const [showLogoutModal, setShowLogoutModal] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(!!document.fullscreenElement);

    useEffect(() => {
        const handleFullscreenChange = () => {
            setIsFullscreen(!!document.fullscreenElement);
        };
        document.addEventListener('fullscreenchange', handleFullscreenChange);
        return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
    }, []);

    useEffect(() => {
        if (!showSettingsDropdown) return;
        const handleClickOutside = (e) => {
            if (settingsRef.current && !settingsRef.current.contains(e.target)) {
                setShowSettingsDropdown(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [showSettingsDropdown]);

    const toggleFullscreen = () => {
        const elem = document.documentElement;
        if (!document.fullscreenElement) {
            if (elem.requestFullscreen) {
                elem.requestFullscreen()
                    .then(() => toast.success('Mode Game Imersif Aktif!'))
                    .catch((err) => console.log(`Gagal Fullscreen: ${err.message}`));
            } else if (elem.webkitRequestFullscreen) {
                elem.webkitRequestFullscreen();
            } else if (elem.msRequestFullscreen) {
                elem.msRequestFullscreen();
            }
        } else if (document.exitFullscreen) {
            document.exitFullscreen()
                .then(() => toast.success('Keluar dari Mode Imersif.'));
        }
        setShowSettingsDropdown(false);
    };

    const triggerLogoutConfirmation = () => {
        setShowSettingsDropdown(false);
        setShowLogoutModal(true);
    };

    const confirmSignOut = () => {
        try {
            setShowLogoutModal(false);
            signOut();
        } catch (error) {
            console.error("Gagal keluar akun secara sistem:", error);
            toast.error("Gagal logout, silakan coba lagi.");
        }
    };

    useEffect(() => {
        const hasSeenInfo = localStorage.getItem('hasSeenFullscreenInfo');
        const hasFinishedSurvey =
            currentUser?.surveyCompleted === true ||
            currentUser?.surveyCompleted === 'true' ||
            Boolean(currentUser?.survey);
        if (!hasSeenInfo && hasFinishedSurvey) {
            setShowInfoModal(true);
        }
    }, [currentUser?.surveyCompleted, currentUser?.survey]);

    const handleCloseInfoModal = () => {
        localStorage.setItem('hasSeenFullscreenInfo', 'true');
        setShowInfoModal(false);
        toast.success('Selamat belajar! Jangan lupa cek menu Pengaturan ya');
    };

    const shortcutMaterials = [
        { id: 'ipa-c1', title: 'Bab 1: Pengukuran & Besaran', subject: 'Sains (IPA)', xpReward: 100 },
        { id: 'mtk-c1', title: 'Bab 1: Aljabar Linear', subject: 'Matematika', xpReward: 120 },
        { id: 'ips-c1', title: 'Bab 1: Interaksi Keruangan', subject: 'IPS', xpReward: 100 }
    ];

    const shortcutQuizzes = [
        { id: 'ipa-q1', title: 'tes', subject: 'Matematika', isCompleted: true },
        { id: 'mtk-q1', title: 'Quiz 1: Eksponen', subject: 'Matematika', isCompleted: false },
        { id: 'ips-q1', title: 'Quiz 1: Konektivitas Ruang', subject: 'IPS', isCompleted: false }
    ];

    const handleShortcutMateriClick = (pathId) => {
        navigate('/forum', { state: { activeTab: 'materi', autoOpenId: pathId } });
    };

    const handleShortcutQuizClick = () => {
        navigate('/quiz');
    };

    const rankCacheKey = currentUser?.uid ? `qp_cached_rank_${currentUser.uid}` : null;
    const [realRank, setRealRank] = useState(() => readSessionCache(rankCacheKey, '-'));
    const [rankLoading, setRankLoading] = useState(() => realRank === '-');

    // Ambil data dashboard di latar belakang agar tampilan utama langsung muncul
    const fetchData = useCallback(async () => {
        if (!currentUser?.uid) return;
        try {
            const [, , leaderboardData] = await Promise.all([
                getAllDailyPaths(),
                getUserProgress(currentUser.uid),
                getLeaderboardData()
            ]);

            if (leaderboardData && leaderboardData.length > 0) {
                const userIndex = leaderboardData.findIndex((player) => player.uid === currentUser.uid);
                const nextRank = userIndex !== -1 ? `#${userIndex + 1}` : '-';
                setRealRank(nextRank);
                writeSessionCache(rankCacheKey, nextRank);
            }
        } catch (err) {
            console.error("Fetch data error:", err);
        } finally {
            setRankLoading(false);
        }
    }, [currentUser?.uid, getLeaderboardData, rankCacheKey]);

    useEffect(() => {
        if (!authLoading) fetchData();
    }, [authLoading, fetchData]);

    const SLIDE_COUNT = 2;
    const AUTO_SCROLL_INTERVAL = 3000;

    const getSlideOffset = (index) => {
        const el = carouselRef.current;
        if (!el) return 0;
        const first = el.children[0];
        const target = el.children[index];
        if (!first || !target) return index * el.clientWidth;
        return target.offsetLeft - first.offsetLeft;
    };

    const handleCarouselScroll = () => {
        const el = carouselRef.current;
        if (!el || el.clientWidth === 0) return;
        const step = el.children[1]
            ? el.children[1].offsetLeft - el.children[0].offsetLeft
            : el.clientWidth;
        const idx = step > 0 ? Math.round(el.scrollLeft / step) : 0;
        const clamped = Math.max(0, Math.min(SLIDE_COUNT - 1, idx));
        if (clamped !== activeSlide) {
            setActiveSlide(clamped);
        }
    };

    const goToSlide = useCallback((index) => {
        const el = carouselRef.current;
        if (!el) return;
        el.scrollTo({ left: getSlideOffset(index), behavior: 'smooth' });
        setActiveSlide(index);
    }, []);

    // Otomatis geser antara view Materi & Kuis setiap 3 detik jika tidak sedang digeser/disentuh
    useEffect(() => {
        if (isCarouselInteracting || showInfoModal || showLogoutModal || showSettingsDropdown) {
            return;
        }

        const interval = setInterval(() => {
            if (document.hidden) return;
            const nextSlide = (activeSlide + 1) % SLIDE_COUNT;
            goToSlide(nextSlide);
        }, AUTO_SCROLL_INTERVAL);

        return () => clearInterval(interval);
    }, [activeSlide, isCarouselInteracting, showInfoModal, showLogoutModal, showSettingsDropdown, goToSlide]);

    const displayLabel = currentUser?.username || currentUser?.name?.split(' ')[0] || 'Pelajar';
    const userInitial = displayLabel ? displayLabel.charAt(0).toUpperCase() : 'U';
    const userScore = currentUser?.score ?? currentUser?.points ?? 0;
    const userCoins = currentUser?.koin ?? currentUser?.coins ?? currentUser?.diamonds ?? 0;
    const userLevel = currentUser?.level ?? Math.floor(userScore / 250) + 1;
    const xpTarget = 250;
    const rawExp = currentUser?.exp ?? currentUser?.xp;
    const xpCurrent = rawExp !== undefined ? rawExp % xpTarget : Math.min(userScore % xpTarget, xpTarget);
    const xpPercent = Math.min(100, Math.max(8, Math.round((xpCurrent / xpTarget) * 100)));

    return (
        <div className={styles.dashboardContainer}>
            {/* --- TOP PROFILE HEADER --- */}
            <header className={styles.topHeader}>
                <div className={styles.userGreet}>
                    <div className={styles.avatarRing}>
                        {currentUser?.photoURL ? (
                            <img
                                src={currentUser.photoURL}
                                alt={displayLabel}
                                className={styles.avatarMini}
                                referrerPolicy="no-referrer"
                            />
                        ) : (
                            <div className={styles.avatarInitialFallback}>{userInitial}</div>
                        )}
                    </div>

                    <div className={styles.greetTextWrapper}>
                        <h2>Halo, {displayLabel} 👋</h2>
                        <div className={styles.levelRow}>
                            <span className={styles.levelBadge}>Lv. {userLevel}</span>
                            <div className={styles.xpBarTrack} role="progressbar" aria-valuenow={xpCurrent} aria-valuemin={0} aria-valuemax={xpTarget}>
                                <div className={styles.xpBarFill} style={{ width: `${xpPercent}%` }} />
                                <span className={styles.xpBarLabel}>{xpCurrent} / {xpTarget} XP</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className={styles.settingsGroup} ref={settingsRef}>
                    <button
                        type="button"
                        className={`${styles.trendBtn} ${showSettingsDropdown ? styles.settingsBtnActive : ''}`}
                        onClick={() => setShowSettingsDropdown((prev) => !prev)}
                        aria-label="Pengaturan & Tema"
                        aria-expanded={showSettingsDropdown}
                        title="Pengaturan & Tema"
                    >
                        <FaGear />
                    </button>

                    {showSettingsDropdown && (
                        <div className={styles.settingsDropdown}>
                            <div className={styles.dropdownHeader}>Pengaturan</div>
                            <div className={styles.dropdownItem}>
                                <span>Mode Gelap</span>
                                <ThemeSwitcher />
                            </div>
                            <div className={styles.dropdownDivider} />
                            <div className={styles.dropdownItem}>
                                <span className={styles.soundLabel}>
                                    {soundEnabled && soundVolume > 0 ? <FaVolumeHigh /> : <FaVolumeXmark />}
                                    Efek Suara
                                </span>
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={soundEnabled}
                                    aria-label="Aktifkan efek suara klik"
                                    data-sound="none"
                                    className={`${styles.iosSwitch} ${soundEnabled ? styles.iosSwitchOn : ''}`}
                                    onClick={toggleSound}
                                >
                                    <span className={styles.iosSwitchThumb} />
                                </button>
                            </div>
                            <div className={`${styles.volumeControlRow} ${!soundEnabled ? styles.volumeDisabled : ''}`}>
                                <div className={styles.volumeHeader}>
                                    <span>Volume</span>
                                    <span className={styles.volumeValue}>{Math.round(soundVolume * 100)}%</span>
                                </div>
                                <input
                                    type="range"
                                    min={0}
                                    max={100}
                                    step={5}
                                    value={Math.round(soundVolume * 100)}
                                    disabled={!soundEnabled}
                                    data-sound="none"
                                    aria-label="Volume efek suara klik"
                                    className={styles.volumeSlider}
                                    style={{ '--vol-pct': `${Math.round(soundVolume * 100)}%` }}
                                    onChange={(e) => setSoundVolume(Number(e.target.value) / 100)}
                                    onPointerUp={() => {
                                        if (soundEnabled && soundVolume > 0) playClick(soundVolume);
                                    }}
                                    onKeyUp={() => {
                                        if (soundEnabled && soundVolume > 0) playClick(soundVolume);
                                    }}
                                />
                            </div>
                            <div className={styles.dropdownDivider} />
                            <button
                                type="button"
                                className={styles.dropdownMenuBtn}
                                onClick={() => {
                                    navigate('/profile');
                                    setShowSettingsDropdown(false);
                                }}
                            >
                                <FaGear /> Edit Profile
                            </button>
                            <button
                                type="button"
                                className={styles.dropdownActionItemBtn}
                                onClick={toggleFullscreen}
                            >
                                <span>{isFullscreen ? 'Keluar Layar Penuh' : 'Mode Layar Penuh'}</span>
                            </button>
                            <div className={styles.dropdownDivider} />
                            <button
                                type="button"
                                className={`${styles.dropdownMenuBtn} ${styles.logoutBtn}`}
                                onClick={triggerLogoutConfirmation}
                            >
                                <FaRightFromBracket /> Keluar Akun
                            </button>
                        </div>
                    )}
                </div>
            </header>

            {/* --- STATS ROW CARD --- */}
            <section className={styles.statsCard} aria-label="Ringkasan Statistik">
                <div className={styles.statItem}>
                    <FaStar className={styles.statIconStar} aria-hidden="true" />
                    <div className={styles.statInfo}>
                        <span className={styles.statLabelMixed}>Score</span>
                        <strong>{userScore.toLocaleString('id-ID')}</strong>
                    </div>
                </div>

                <div className={styles.divider} aria-hidden="true" />

                <div className={styles.statItem}>
                    <FaChartLine className={styles.statIconRank} aria-hidden="true" />
                    <div className={styles.statInfo}>
                        <span>RANK</span>
                        <strong>{rankLoading && realRank === '-' ? '...' : realRank}</strong>
                    </div>
                </div>

                <div className={styles.divider} aria-hidden="true" />

                <div className={styles.statItem}>
                    <FaCoins className={styles.statIconCoin} aria-hidden="true" />
                    <div className={styles.statInfo}>
                        <span>KOIN</span>
                        <strong>{userCoins.toLocaleString('id-ID')}</strong>
                    </div>
                </div>
            </section>

            {/* --- SWIPEABLE CAROUSEL: MISI & KUIS SELESAI REVIEW --- */}
            <section
                className={styles.carouselSection}
                onMouseEnter={() => setIsCarouselInteracting(true)}
                onMouseLeave={() => setIsCarouselInteracting(false)}
                onTouchStart={() => setIsCarouselInteracting(true)}
                onTouchEnd={() => setIsCarouselInteracting(false)}
                onTouchCancel={() => setIsCarouselInteracting(false)}
            >
                <div
                    ref={carouselRef}
                    className={styles.carouselViewport}
                    onScroll={handleCarouselScroll}
                >
                    {/* Slide 1: Misi Pembelajaran Hari Ini */}
                    <div className={styles.carouselSlide}>
                        <div className={styles.sectionHeader}>
                            <h3>Misi Pembelajaran Hari Ini</h3>
                            <button
                                type="button"
                                className={styles.seeAllLink}
                                onClick={() => navigate('/forum')}
                            >
                                Lihat Semua
                            </button>
                        </div>

                        <div className={styles.dailyPathListStack}>
                            {shortcutMaterials.length > 0 ? (
                                shortcutMaterials.map((path) => (
                                    <button
                                        key={path.id}
                                        type="button"
                                        className={styles.pathChallengeCardRow}
                                        onClick={() => handleShortcutMateriClick(path.id)}
                                    >
                                        <div className={`${styles.pathIconBoxLeft} ${styles.iconToneBlue}`}>
                                            <FaBookOpen aria-hidden="true" />
                                        </div>
                                        <div className={styles.quizInfo}>
                                            <h4>{path.title}</h4>
                                            <p>{path.subject} • {path.xpReward} XP</p>
                                        </div>
                                        <FaChevronRight className={styles.arrowIcon} aria-hidden="true" />
                                    </button>
                                ))
                            ) : (
                                <div className={styles.emptyCard}>Belum ada tantangan materi aktif.</div>
                            )}
                        </div>
                    </div>

                    {/* Slide 2: Kuis Selesai Review */}
                    <div className={styles.carouselSlide}>
                        <div className={styles.sectionHeader}>
                            <h3>Kuis Selesai Review</h3>
                            <button
                                type="button"
                                className={styles.seeAllLink}
                                onClick={() => navigate('/quiz')}
                            >
                                Lihat Semua
                            </button>
                        </div>

                        <div className={styles.dailyPathListStack}>
                            {shortcutQuizzes.length > 0 ? (
                                shortcutQuizzes.map((quiz) => (
                                    <button
                                        key={quiz.id}
                                        type="button"
                                        className={styles.pathChallengeCardRow}
                                        onClick={handleShortcutQuizClick}
                                    >
                                        <div
                                            className={`${styles.pathIconBoxLeft} ${
                                                quiz.isCompleted ? styles.iconToneGreen : styles.iconToneBlue
                                            }`}
                                        >
                                            <FaStar aria-hidden="true" />
                                        </div>
                                        <div className={styles.quizInfo}>
                                            <h4>{quiz.title}</h4>
                                            <p>
                                                {quiz.subject} •{' '}
                                                <span className={quiz.isCompleted ? styles.statusDoneTxt : styles.statusProgressTxt}>
                                                    {quiz.isCompleted ? 'Selesai' : 'Belum Mulai'}
                                                </span>
                                            </p>
                                        </div>
                                        <FaChevronRight className={styles.arrowIcon} aria-hidden="true" />
                                    </button>
                                ))
                            ) : (
                                <div className={styles.emptyCard}>Belum ada kuis tersedia.</div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Pagination Indicators */}
                <div className={styles.carouselIndicators} role="tablist" aria-label="Pilih slide">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeSlide === 0}
                        aria-label="Misi Pembelajaran Hari Ini"
                        className={`${styles.indicatorDot} ${activeSlide === 0 ? styles.indicatorActive : ''}`}
                        onClick={() => goToSlide(0)}
                    />
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeSlide === 1}
                        aria-label="Kuis Selesai Review"
                        className={`${styles.indicatorDot} ${activeSlide === 1 ? styles.indicatorActive : ''}`}
                        onClick={() => goToSlide(1)}
                    />
                </div>
            </section>

            {/* --- MODE KOMPETISI (MABAR) --- */}
            <section className={styles.sectionArea}>
                <div className={styles.sectionHeader}>
                    <h3>Mode Kompetisi (Mabar)</h3>
                </div>

                <div className={styles.contestGrid}>
                    <button
                        type="button"
                        className={styles.contestCard}
                        onClick={() => navigate('/contest/group')}
                    >
                        <div className={`${styles.contestIconBg} ${styles.contestBlue}`}>
                            <FaUsers aria-hidden="true" />
                        </div>
                        <h4>Kontes Grup</h4>
                        <p>Mabar massal terjadwal</p>
                    </button>

                    <button
                        type="button"
                        className={styles.contestCard}
                        onClick={() => navigate('/contest/1v1')}
                    >
                        <div className={`${styles.contestIconBg} ${styles.contestAmber}`}>
                            <FaUser aria-hidden="true" />
                        </div>
                        <h4>Duel 1 vs 1</h4>
                        <p>Tanding adu mekanik</p>
                    </button>
                </div>
            </section>

            {showInfoModal && (
                <div className={styles.fullscreenModalOverlay}>
                    <div className={styles.gameModalContentBox}>
                        <div className={styles.gameIconPulseWrapper}>
                            <span role="img" aria-label="Tips">💡</span>
                        </div>
                        <h3>Tips Pengalaman Belajar!</h3>
                        <p>
                            Agar belajar dan kompetisi duel mabar kamu menjadi lebih fokus, imersif, dan bebas dari gangguan, kamu bisa mengaktifkan <strong>Mode Layar Penuh (Fullscreen)</strong> kapan saja melalui ikon <strong>Pengaturan</strong> di sebelah nama kamu!
                        </p>
                        <button type="button" className={styles.enterGameModeBtn} onClick={handleCloseInfoModal}>
                            Siap, Saya Mengerti!
                        </button>
                    </div>
                </div>
            )}

            {showLogoutModal && (
                <div className={styles.logoutModalOverlay} onClick={() => setShowLogoutModal(false)}>
                    <div className={styles.logoutModalContent} onClick={(e) => e.stopPropagation()}>
                        <div className={styles.logoutWarnIcon}>
                            <FaRightFromBracket />
                        </div>
                        <h3>Mau Keluar Sekarang?</h3>
                        <p>Kamu harus memasukkan kembali email dan kata sandi pada sesi berikutnya untuk masuk ke dashboard.</p>
                        <div className={styles.logoutModalActions}>
                            <button
                                type="button"
                                className={styles.logoutCancelBtn}
                                onClick={() => setShowLogoutModal(false)}
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                className={styles.logoutConfirmBtn}
                                onClick={confirmSignOut}
                            >
                                Keluar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default DailyPathDashboard;
