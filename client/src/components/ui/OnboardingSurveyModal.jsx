// client/src/components/ui/OnboardingSurveyModal.jsx
// Overlay survei singkat setelah pendaftaran (termasuk kesempatan ubah username)
// dan menyimpan hasilnya langsung ke dokumen Firestore `users/{uid}`.

import React, { useState, useEffect } from 'react';
import { doc, updateDoc, serverTimestamp, collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../config/firebaseConfig';
import { useAuth } from '../../contexts/AuthContext';
import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH, sanitizeUsernameInput } from '../../constants/username';
import {
    DEFAULT_LEARNING_LEVEL,
    mapSurveyRoleToLevel,
    saveLocalLearningLevel,
} from '../../constants/learningLevel';
import toast from 'react-hot-toast';
import {
    FaUserGraduate,
    FaGraduationCap,
    FaChalkboardUser,
    FaUsers,
    FaBookOpen,
    FaEllipsis,
    FaTiktok,
    FaInstagram,
    FaYoutube,
    FaUserGroup,
    FaSchool,
    FaGlobe,
    FaTrophy,
    FaFilePen,
    FaLightbulb,
    FaGamepad,
    FaAt,
    FaArrowRight,
    FaArrowLeft,
    FaCheck,
    FaSpinner
} from 'react-icons/fa6';
import styles from './OnboardingSurveyModal.module.css';

const ROLE_OPTIONS = [
    { value: 'Pelajar SD (Kelas 4–6)', label: 'Pelajar SD (Kelas 4–6)', desc: 'Membangun dasar pemahaman', icon: FaBookOpen },
    { value: 'Pelajar SMP', label: 'Pelajar SMP', desc: 'Mengasah logika & penerapan', icon: FaBookOpen },
    { value: 'Pelajar SMA / SMK', label: 'Pelajar SMA / SMK', desc: 'Fokus ujian & olimpiade', icon: FaUserGraduate },
    { value: 'Mahasiswa', label: 'Mahasiswa', desc: 'Asah logika & wawasan', icon: FaGraduationCap },
    { value: 'Guru / Pengajar', label: 'Guru / Pengajar', desc: 'Mencari referensi soal', icon: FaChalkboardUser },
    { value: 'Orang Tua / Wali', label: 'Orang Tua / Wali', desc: 'Mendampingi belajar anak', icon: FaUsers },
    { value: 'Lainnya', label: 'Lainnya', desc: 'Profesi atau status lain', icon: FaEllipsis }
];

const SOURCE_OPTIONS = [
    { value: 'TikTok', label: 'TikTok', icon: FaTiktok },
    { value: 'Instagram', label: 'Instagram', icon: FaInstagram },
    { value: 'YouTube', label: 'YouTube', icon: FaYoutube },
    { value: 'Teman / Keluarga', label: 'Teman / Keluarga', icon: FaUserGroup },
    { value: 'Sekolah / Guru', label: 'Sekolah / Guru', icon: FaSchool },
    { value: 'Google / Pencarian', label: 'Google / Web', icon: FaGlobe },
    { value: 'Lainnya', label: 'Lainnya', icon: FaEllipsis }
];

const GOAL_OPTIONS = [
    { value: 'Persiapan Olimpiade', label: 'Persiapan Olimpiade / Lomba', desc: 'Latihan soal kompetisi nasional', icon: FaTrophy },
    { value: 'Latihan Ujian Sekolah', label: 'Latihan Soal & Ujian', desc: 'Tingkatkan nilai harian & ujian', icon: FaFilePen },
    { value: 'Belajar Materi Baru', label: 'Belajar Materi Baru', desc: 'Pahami konsep tiap bab dengan mudah', icon: FaLightbulb },
    { value: 'Mabar & Duel Kuis', label: 'Mabar & Duel Kuis Seru', desc: 'Tanding cepat bareng teman', icon: FaGamepad }
];

const TOTAL_STEPS = 4; // 0: Peran, 1: Sumber, 2: Tujuan, 3: Username

const sanitizeUsername = (value) => sanitizeUsernameInput(value);

const OnboardingSurveyModal = () => {
    const { currentUser, isEmailVerified, refreshUserData } = useAuth();
    const [step, setStep] = useState(0);
    const [selectedRole, setSelectedRole] = useState('');
    const [roleOther, setRoleOther] = useState('');
    const [selectedSource, setSelectedSource] = useState('');
    const [sourceOther, setSourceOther] = useState('');
    const [selectedGoal, setSelectedGoal] = useState('');
    const [usernameInput, setUsernameInput] = useState('');
    const [usernameError, setUsernameError] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (currentUser?.username) {
            setUsernameInput((prev) => prev || sanitizeUsernameInput(currentUser.username));
        }
    }, [currentUser?.username]);

    const isSurveyDone =
        currentUser?.surveyCompleted === true ||
        currentUser?.surveyCompleted === 'true' ||
        Boolean(currentUser?.survey);

    // Tampilkan hanya untuk pengguna terverifikasi yang belum menyelesaikan survei
    const shouldShow = Boolean(currentUser?.uid && isEmailVerified && !isSurveyDone);

    if (!shouldShow) return null;

    const cleanUsername = sanitizeUsername(usernameInput);

    const canProceed =
        (step === 0 && Boolean(selectedRole) && (selectedRole !== 'Lainnya' || roleOther.trim().length > 0)) ||
        (step === 1 && Boolean(selectedSource) && (selectedSource !== 'Lainnya' || sourceOther.trim().length > 0)) ||
        (step === 2 && Boolean(selectedGoal)) ||
        (step === 3 && cleanUsername.length >= 3);

    const saveSurveyToFirestore = async (surveyPayload, nextUsername = null) => {
        if (!currentUser?.uid || saving) return;
        setSaving(true);
        setUsernameError('');
        try {
            const derivedLevel = mapSurveyRoleToLevel(surveyPayload) || DEFAULT_LEARNING_LEVEL;
            const updatePayload = {
                surveyCompleted: true,
                learningLevel: derivedLevel,
                survey: {
                    ...surveyPayload,
                    learningLevel: derivedLevel,
                    completedAt: serverTimestamp()
                }
            };

            if (nextUsername && nextUsername !== (currentUser.username || '').toLowerCase()) {
                const usersRef = collection(db, 'users');
                const snap = await getDocs(query(usersRef, where('username', '==', nextUsername)));
                const takenByOther = snap.docs.some((docSnap) => docSnap.id !== currentUser.uid);
                if (takenByOther) {
                    setUsernameError('Username ini sudah dipakai. Coba pilih yang lain.');
                    setSaving(false);
                    return;
                }
                updatePayload.username = nextUsername;
            } else if (nextUsername) {
                updatePayload.username = nextUsername;
            }

            const userDocRef = doc(db, 'users', currentUser.uid);
            await updateDoc(userDocRef, updatePayload);
            saveLocalLearningLevel(currentUser.uid, derivedLevel);
            await refreshUserData();
            toast.success(
                surveyPayload.skipped
                    ? 'Selamat datang di QuizPride!'
                    : 'Profil & username kamu sudah disimpan!'
            );
        } catch (error) {
            console.error('Gagal menyimpan survei onboarding:', error);
            toast.error('Gagal menyimpan data survei. Coba lagi ya.');
        } finally {
            setSaving(false);
        }
    };

    const handleNext = () => {
        if (!canProceed || saving) return;
        if (step < TOTAL_STEPS - 1) {
            setStep((prev) => prev + 1);
        } else {
            saveSurveyToFirestore(
                {
                    role: selectedRole === 'Lainnya' ? roleOther.trim() : selectedRole,
                    roleCategory: selectedRole,
                    source: selectedSource === 'Lainnya' ? sourceOther.trim() : selectedSource,
                    sourceCategory: selectedSource,
                    goal: selectedGoal,
                    skipped: false
                },
                cleanUsername
            );
        }
    };

    const handleBack = () => {
        if (step > 0 && !saving) {
            setUsernameError('');
            setStep((prev) => prev - 1);
        }
    };

    const handleSkip = () => {
        saveSurveyToFirestore({
            skipped: true
        });
    };

    const progressPercent = Math.round(((step + 1) / TOTAL_STEPS) * 100);
    const displayGreet = currentUser?.username || currentUser?.name?.split(' ')[0] || 'Pelajar';

    return (
        <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="survey-title">
            <div className={styles.card}>
                {/* Header & Progress */}
                <div className={styles.topRow}>
                    <span className={styles.stepLabel}>Langkah {step + 1} dari {TOTAL_STEPS}</span>
                    {step < TOTAL_STEPS - 1 && (
                        <button
                            type="button"
                            className={styles.skipBtn}
                            onClick={handleSkip}
                            disabled={saving}
                        >
                            Lewati
                        </button>
                    )}
                </div>

                <div className={styles.progressTrack} aria-hidden="true">
                    <div className={styles.progressFill} style={{ width: `${progressPercent}%` }} />
                </div>

                {/* Konten Dinamis Tiap Langkah */}
                <div key={step} className={styles.stepContent}>
                    {step === 0 && (
                        <>
                            <h2 id="survey-title" className={styles.title}>
                                Halo, {displayGreet}! Kamu siapa nih?
                            </h2>
                            <p className={styles.subtitle}>
                                Bantu kami menyesuaikan pengalaman belajar QuizPride untukmu.
                            </p>

                            <div className={styles.optionsList}>
                                {ROLE_OPTIONS.map((option) => {
                                    const Icon = option.icon;
                                    const isActive = selectedRole === option.value;
                                    return (
                                        <button
                                            key={option.value}
                                            type="button"
                                            className={`${styles.optionCard} ${isActive ? styles.optionActive : ''}`}
                                            onClick={() => setSelectedRole(option.value)}
                                        >
                                            <span className={styles.optionIcon}>
                                                <Icon aria-hidden="true" />
                                            </span>
                                            <span className={styles.optionText}>
                                                <strong>{option.label}</strong>
                                                <small>{option.desc}</small>
                                            </span>
                                            <span className={styles.checkCircle} aria-hidden="true">
                                                {isActive && <FaCheck />}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>

                            {selectedRole === 'Lainnya' && (
                                <input
                                    type="text"
                                    className={styles.otherInput}
                                    placeholder="Tulis peran atau statusmu..."
                                    value={roleOther}
                                    onChange={(e) => setRoleOther(e.target.value)}
                                    maxLength={60}
                                    autoFocus
                                />
                            )}
                        </>
                    )}

                    {step === 1 && (
                        <>
                            <h2 id="survey-title" className={styles.title}>
                                Tahu QuizPride dari mana?
                            </h2>
                            <p className={styles.subtitle}>
                                Kami penasaran dari mana kamu pertama kali menemukan platform ini.
                            </p>

                            <div className={styles.sourceGrid}>
                                {SOURCE_OPTIONS.map((option) => {
                                    const Icon = option.icon;
                                    const isActive = selectedSource === option.value;
                                    return (
                                        <button
                                            key={option.value}
                                            type="button"
                                            className={`${styles.sourceChip} ${isActive ? styles.optionActive : ''}`}
                                            onClick={() => setSelectedSource(option.value)}
                                        >
                                            <span className={styles.optionIconSmall}>
                                                <Icon aria-hidden="true" />
                                            </span>
                                            <span>{option.label}</span>
                                        </button>
                                    );
                                })}
                            </div>

                            {selectedSource === 'Lainnya' && (
                                <input
                                    type="text"
                                    className={styles.otherInput}
                                    placeholder="Ceritakan tahu dari mana..."
                                    value={sourceOther}
                                    onChange={(e) => setSourceOther(e.target.value)}
                                    maxLength={80}
                                    autoFocus
                                />
                            )}
                        </>
                    )}

                    {step === 2 && (
                        <>
                            <h2 id="survey-title" className={styles.title}>
                                Apa tujuan utamamu?
                            </h2>
                            <p className={styles.subtitle}>
                                Pilih fokus utamamu agar rekomendasi latihan makin tepat.
                            </p>

                            <div className={styles.optionsList}>
                                {GOAL_OPTIONS.map((option) => {
                                    const Icon = option.icon;
                                    const isActive = selectedGoal === option.value;
                                    return (
                                        <button
                                            key={option.value}
                                            type="button"
                                            className={`${styles.optionCard} ${isActive ? styles.optionActive : ''}`}
                                            onClick={() => setSelectedGoal(option.value)}
                                        >
                                            <span className={styles.optionIcon}>
                                                <Icon aria-hidden="true" />
                                            </span>
                                            <span className={styles.optionText}>
                                                <strong>{option.label}</strong>
                                                <small>{option.desc}</small>
                                            </span>
                                            <span className={styles.checkCircle} aria-hidden="true">
                                                {isActive && <FaCheck />}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </>
                    )}

                    {step === 3 && (
                        <>
                            <h2 id="survey-title" className={styles.title}>
                                Cek Username Kamu!
                            </h2>
                            <p className={styles.subtitle}>
                                Username ini yang tampil di game, chat, dan papan peringkat. Kamu boleh tetap memakai ini atau menggantinya sekarang — nanti juga bisa diubah di menu <strong>Profil</strong>.
                            </p>

                            <div className={styles.usernameBox}>
                                <span className={styles.usernamePrefix} aria-hidden="true">
                                    <FaAt />
                                </span>
                                <input
                                    type="text"
                                    className={styles.usernameInput}
                                    value={usernameInput}
                                    onChange={(e) => {
                                        setUsernameInput(sanitizeUsername(e.target.value));
                                        if (usernameError) setUsernameError('');
                                    }}
                                    placeholder="contoh: fauzi1234"
                                    maxLength={USERNAME_MAX_LENGTH}
                                    autoComplete="username"
                                    autoFocus
                                />
                            </div>

                            {usernameError ? (
                                <p className={styles.errorHint}>{usernameError}</p>
                            ) : (
                                <p className={styles.helperHint}>
                                    {USERNAME_MIN_LENGTH}–{USERNAME_MAX_LENGTH} karakter ({usernameInput.length}/{USERNAME_MAX_LENGTH}) · huruf kecil, angka, titik, atau garis bawah.
                                </p>
                            )}
                        </>
                    )}
                </div>

                {/* Footer Aksi */}
                <div className={styles.footer}>
                    {step > 0 && (
                        <button
                            type="button"
                            className={styles.backBtn}
                            onClick={handleBack}
                            disabled={saving}
                            aria-label="Kembali ke langkah sebelumnya"
                        >
                            <FaArrowLeft />
                        </button>
                    )}

                    <button
                        type="button"
                        className={styles.nextBtn}
                        onClick={handleNext}
                        disabled={!canProceed || saving}
                    >
                        {saving ? (
                            <>
                                <FaSpinner className={styles.spinner} /> Menyimpan...
                            </>
                        ) : step < TOTAL_STEPS - 1 ? (
                            <>
                                Lanjut <FaArrowRight />
                            </>
                        ) : (
                            <>
                                Simpan &amp; Mulai <FaCheck />
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default OnboardingSurveyModal;
