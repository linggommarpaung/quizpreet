// client/src/pages/IndexPage.jsx

import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    FaArrowRight,
    FaBolt,
    FaCompassDrafting,
    FaEarthAsia,
    FaFlask,
    FaLayerGroup,
    FaUsers,
    FaBookOpen,
    FaGlobe
} from 'react-icons/fa6';
import { useAuth } from '../contexts/AuthContext';
import { useGDPR } from '../contexts/GDPRContext';
import styles from './IndexPage.module.css';
import DailyPathDashboard from '../components/ui/DailyPathDashboard';
import { getAppName } from '../services/firestoreService';

const SUBJECTS = [
    {
        id: 'mtk',
        name: 'Matematika',
        description: 'Analisis logika, aljabar, geometri, dan teori bilangan standar kompetisi.',
        icon: FaCompassDrafting,
        tone: 'amber'
    },
    {
        id: 'ipa',
        name: 'IPA (Sains)',
        description: 'Eksplorasi mendalam mekanika fisik, konsep kimia, dan ekosistem biologi.',
        icon: FaFlask,
        tone: 'sky'
    },
    {
        id: 'ips',
        name: 'IPS (Sosial)',
        description: 'Kupas tuntas dinamika geografi, sejarah nasional, dan pemahaman ekonomi.',
        icon: FaEarthAsia,
        tone: 'emerald'
    },
    {
        id: 'en',
        name: 'Bahasa Inggris',
        description: 'Penguasaan struktur gramatikal tingkat lanjut, teks bacaan, dan kosakata.',
        icon: FaGlobe,
        tone: 'royal'
    },
    {
        id: 'id',
        name: 'Bahasa Indonesia',
        description: 'Pendalaman penalaran linguistik, analisis wacana, dan kaidah kebahasaan.',
        icon: FaBookOpen,
        tone: 'rose'
    }
];

const FEATURES = [
    {
        id: 'modul',
        title: 'Modul Terstruktur',
        description: 'Materi pembelajaran komprehensif yang disusun rapi sesuai dengan kisi-kisi silabus olimpiade terbaru.',
        icon: FaLayerGroup,
        tone: 'royal'
    },
    {
        id: 'simulasi',
        title: 'Simulasi Ujian',
        description: 'Uji kesiapan mental dan pemahaman materi lewat sistem kuis interaktif dengan penilaian instan.',
        icon: FaBolt,
        tone: 'amber'
    },
    {
        id: 'diskusi',
        title: 'Ruang Diskusi',
        description: 'Berbagi strategi penyelesaian soal sulit bersama rekan seperjuangan dari berbagai sekolah.',
        icon: FaUsers,
        tone: 'sky'
    }
];

const renderBrandWordmark = (name) => {
    const clean = (name || 'QuizPride').trim();
    const lower = clean.toLowerCase();
    if (lower.startsWith('quiz') && clean.length > 4) {
        return (
            <>
                <span className={styles.logoPrimary}>{clean.slice(0, 4)}</span>
                <span className={styles.logoSecondary}>{clean.slice(4)}</span>
            </>
        );
    }
    return <span className={styles.logoSecondary}>{clean}</span>;
};

// --- Halaman Landing untuk Pengguna yang Belum Login ---
const LandingPage = () => {
    const navigate = useNavigate();
    const { requestConsent } = useGDPR();
    const [appName, setAppName] = useState('QuizPride');
    const [scrollProgress, setScrollProgress] = useState(0);
    const [isScrolled, setIsScrolled] = useState(false);
    const pageRef = useRef(null);

    useEffect(() => {
        const fetchAppName = async () => {
            try {
                const name = await getAppName();
                if (name && name.trim().toLowerCase() !== 'quizpreet') {
                    setAppName(name.trim());
                }
            } catch (error) {
                console.error("Gagal mengambil nama aplikasi:", error);
            }
        };
        fetchAppName();
    }, []);

    // Scroll progress bar & subtle sticky header state
    useEffect(() => {
        const handleScroll = () => {
            const scrollTop = window.scrollY || document.documentElement.scrollTop;
            const docHeight = document.documentElement.scrollHeight - window.innerHeight;
            const progress = docHeight > 0 ? Math.min(Math.max(scrollTop / docHeight, 0), 1) : 0;
            setScrollProgress(progress);
            setIsScrolled(scrollTop > 16);
        };

        handleScroll();
        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    // Smooth scroll-triggered reveal animations that play immediately (even during touch drag)
    // and replay whenever cards leave and re-enter the viewport
    useEffect(() => {
        const root = pageRef.current;
        if (!root) return;

        const targets = Array.from(root.querySelectorAll('[data-reveal]'));
        if (targets.length === 0) return;

        const prefersReduced =
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (prefersReduced) {
            targets.forEach((el) => el.setAttribute('data-visible', 'true'));
            return;
        }

        let rafId = null;

        const updateVisibility = () => {
            rafId = null;
            const vh = window.innerHeight || document.documentElement.clientHeight;

            targets.forEach((el) => {
                const rect = el.getBoundingClientRect();
                const isVisible = rect.bottom > 0 && rect.top < vh;
                const isFarOut = rect.bottom < -40 || rect.top > vh + 40;

                if (isVisible) {
                    if (el.getAttribute('data-visible') !== 'true') {
                        el.setAttribute('data-visible', 'true');
                    }
                } else if (isFarOut) {
                    if (el.getAttribute('data-visible') !== 'false') {
                        el.setAttribute('data-visible', 'false');
                    }
                }
            });
        };

        const scheduleCheck = () => {
            if (rafId === null) {
                rafId = window.requestAnimationFrame(updateVisibility);
            }
        };

        // Run immediately on mount
        updateVisibility();

        // Listen directly to scroll, touchmove, wheel, and resize so mobile triggers
        // while the user's finger is still moving (without waiting for touchend/momentum stop)
        window.addEventListener('scroll', scheduleCheck, { passive: true });
        window.addEventListener('touchmove', scheduleCheck, { passive: true });
        window.addEventListener('wheel', scheduleCheck, { passive: true });
        window.addEventListener('resize', scheduleCheck, { passive: true });

        let observer = null;
        if (typeof IntersectionObserver !== 'undefined') {
            observer = new IntersectionObserver(
                () => {
                    scheduleCheck();
                },
                { threshold: 0, rootMargin: '0px' }
            );
            targets.forEach((el) => observer.observe(el));
        }

        return () => {
            if (rafId !== null) window.cancelAnimationFrame(rafId);
            window.removeEventListener('scroll', scheduleCheck);
            window.removeEventListener('touchmove', scheduleCheck);
            window.removeEventListener('wheel', scheduleCheck);
            window.removeEventListener('resize', scheduleCheck);
            if (observer) observer.disconnect();
        };
    }, []);

    const handleCardPointerMove = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
        e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
    };

    const handleStart = () => {
        requestConsent(() => {
            navigate('/auth');
        });
    };

    const scrollToSection = (sectionId) => {
        const target = document.getElementById(sectionId);
        if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    return (
        <div ref={pageRef} className={styles.landingContainer}>
            {/* Ambient animated blue background */}
            <div className={styles.ambientLayer} aria-hidden="true">
                <div className={`${styles.ambientOrb} ${styles.orbOne}`} />
                <div className={`${styles.ambientOrb} ${styles.orbTwo}`} />
                <div className={`${styles.ambientOrb} ${styles.orbThree}`} />
                <div className={styles.dotGrid} />
            </div>

            {/* Sticky Top Bar */}
            <header className={`${styles.header} ${isScrolled ? styles.headerScrolled : ''}`}>
                <div className={styles.headerInner}>
                    <a
                        href="#top"
                        onClick={(e) => {
                            e.preventDefault();
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={styles.logo}
                        aria-label={`${appName} Beranda`}
                    >
                        <img
                            src="/quizpride-icon.png"
                            alt=""
                            className={styles.logoIcon}
                            aria-hidden="true"
                        />
                        <span>{renderBrandWordmark(appName)}</span>
                    </a>

                    <nav className={styles.navLinks} aria-label="Navigasi utama">
                        <a
                            href="#bidang"
                            onClick={(e) => {
                                e.preventDefault();
                                scrollToSection('bidang');
                            }}
                            className={styles.navLink}
                        >
                            Bidang Fokus
                        </a>
                        <a
                            href="#fitur"
                            onClick={(e) => {
                                e.preventDefault();
                                scrollToSection('fitur');
                            }}
                            className={styles.navLink}
                        >
                            Keunggulan
                        </a>
                    </nav>

                    <button type="button" onClick={handleStart} className={styles.loginButton}>
                        Masuk Akun
                    </button>
                </div>
                <div
                    className={styles.scrollProgressTrack}
                    aria-hidden="true"
                >
                    <div
                        className={styles.scrollProgressBar}
                        style={{ transform: `scaleX(${scrollProgress})` }}
                    />
                </div>
            </header>

            {/* Hero Section */}
            <main id="top" className={styles.heroSection}>
                <div className={styles.heroContent}>
                    <p className={`${styles.heroKicker} ${styles.heroEnter} ${styles.delay1}`}>
                        <span className={styles.kickerLine} aria-hidden="true" />
                        Pusat Persiapan Olimpiade Nasional
                        <span className={styles.kickerLine} aria-hidden="true" />
                    </p>

                    <h1 className={`${styles.tagline} ${styles.heroEnter} ${styles.delay2}`}>
                        Cara Pintar Kuasai Materi dan Raih{' '}
                        <span className={styles.highlight}>Medali Emas</span>
                    </h1>

                    <p className={`${styles.description} ${styles.heroEnter} ${styles.delay3}`}>
                        Platform belajar dan simulasi ujian terpadu untuk kompetisi sains dan bahasa tingkat nasional. Akses ratusan modul terstruktur dan uji pemahamanmu secara real-time.
                    </p>

                    <div className={`${styles.ctaGroup} ${styles.heroEnter} ${styles.delay4}`}>
                        <button type="button" onClick={handleStart} className={styles.ctaButton}>
                            <span>Mulai Belajar Sekarang</span>
                            <FaArrowRight className={styles.ctaArrow} aria-hidden="true" />
                        </button>
                    </div>
                </div>
            </main>

            {/* Section Bidang Fokus Olimpiade */}
            <section id="bidang" className={styles.subjectsSection}>
                <div className={styles.sectionHeader} data-reveal="true">
                    <h2 className={styles.sectionTitle}>Pilih Bidang Fokus Olimpiade</h2>
                </div>

                <div className={styles.subjectGrid}>
                    {SUBJECTS.map((subject, index) => {
                        const IconComponent = subject.icon;
                        const spanClass = index < 3 ? styles.spanThird : styles.spanHalf;
                        return (
                            <button
                                key={subject.id}
                                type="button"
                                onClick={handleStart}
                                onMouseMove={handleCardPointerMove}
                                data-reveal="true"
                                data-tone={subject.tone}
                                style={{ '--reveal-delay': `${index * 70}ms` }}
                                className={`${styles.subjectCard} ${spanClass}`}
                            >
                                <div className={styles.cardTopRow}>
                                    <div className={styles.subjectIconBox}>
                                        <IconComponent aria-hidden="true" />
                                    </div>
                                    <FaArrowRight className={styles.cardArrow} aria-hidden="true" />
                                </div>
                                <div className={styles.cardText}>
                                    <h3>{subject.name}</h3>
                                    <p>{subject.description}</p>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </section>

            {/* Section Fitur Utama */}
            <section id="fitur" className={styles.featureSection}>
                <div className={styles.featureGrid}>
                    {FEATURES.map((feature, index) => {
                        const IconComponent = feature.icon;
                        return (
                            <article
                                key={feature.id}
                                onMouseMove={handleCardPointerMove}
                                data-reveal="true"
                                data-tone={feature.tone}
                                style={{ '--reveal-delay': `${index * 90}ms` }}
                                className={styles.featureCard}
                            >
                                <div className={styles.featureIconContainer}>
                                    <IconComponent aria-hidden="true" />
                                </div>
                                <h3>{feature.title}</h3>
                                <p>{feature.description}</p>
                            </article>
                        );
                    })}
                </div>
            </section>

            {/* Footer */}
            <footer className={styles.footer}>
                <p>
                    © 2026 {appName} Platform. Semua materi dirancang khusus untuk persiapan kompetisi resmi.
                </p>
            </footer>
        </div>
    );
};

// --- Halaman Utama dengan Logika Tampilan ---
const IndexPage = () => {
    const { currentUser } = useAuth();

    return currentUser ? <DailyPathDashboard /> : <LandingPage />;
};

export default IndexPage;
