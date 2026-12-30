// client/src/pages/AuthPage.jsx

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useAppSettings } from '../contexts/AppSettingsContext';
import { useGDPR } from '../contexts/GDPRContext';
import styles from './AuthPage.module.css';

import LoginForm from '../components/ui/LoginForm';
import SignupForm from '../components/ui/SignupForm';
import ForgotPasswordForm from '../components/ui/ForgotPasswordForm';
import EmailVerificationCard from '../components/ui/EmailVerificationCard';
import RegistrationClosedModal from '../components/ui/RegistrationClosedModal';
import Spinner from '../components/ui/Spinner';
import { FaScrewdriverWrench } from 'react-icons/fa6';

const HEADER_COPY = {
    login: {
        title: 'Selamat Datang!',
        subtitle: 'Persiapkan diri untuk kompetisi olimpiade nasional tingkat tinggi.'
    },
    signup: {
        title: 'Buat Akun',
        subtitle: 'Persiapkan diri untuk kompetisi olimpiade nasional tingkat tinggi.'
    },
    forgot: {
        title: 'Reset Password',
        subtitle: 'Masukkan email Anda untuk menerima link reset password.'
    }
};

const AuthPage = () => {
    const [authMode, setAuthMode] = useState('login'); // 'login' | 'signup' | 'forgot' | 'verify'
    const [verifyState, setVerifyState] = useState({ email: '', mode: 'signup' });
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [showRegClosedModal, setShowRegClosedModal] = useState(false);
    const { requestConsent } = useGDPR();
    const { allowRegistration, maintenanceMode } = useAppSettings() || {};

    const {
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        checkEmailVerification,
        resendVerificationEmail,
        signOut,
        loading
    } = useAuth();

    const busy = loading || isSubmitting;

    const handleGoogleSignIn = () => {
        if (busy) return;
        requestConsent(async () => {
            setIsSubmitting(true);
            try {
                const result = await signInWithGoogle();
                if (result?.status === 'registration_closed') {
                    setShowRegClosedModal(true);
                }
            } catch (error) {
                console.error('Google Sign-In failed from AuthPage:', error);
            } finally {
                setIsSubmitting(false);
            }
        });
    };

    const handleEmailLogin = (email, password) => {
        if (busy) return;
        requestConsent(async () => {
            setIsSubmitting(true);
            try {
                const result = await signInWithEmail(email, password);
                if (result?.status === 'unverified') {
                    setVerifyState({ email: result.email || email, mode: 'login' });
                    setAuthMode('verify');
                }
            } finally {
                setIsSubmitting(false);
            }
        });
    };

    const handleEmailSignup = (email, password, fullName) => {
        if (busy) return;
        if (allowRegistration === false) {
            setShowRegClosedModal(true);
            return;
        }
        requestConsent(async () => {
            setIsSubmitting(true);
            try {
                const result = await signUpWithEmail(email, password, fullName);
                if (result?.status === 'registration_closed') {
                    setShowRegClosedModal(true);
                } else if (result?.status === 'verify_sent') {
                    setVerifyState({ email: result.email || email, mode: 'signup' });
                    setAuthMode('verify');
                }
            } finally {
                setIsSubmitting(false);
            }
        });
    };

    const handleSwitchToSignup = () => {
        if (allowRegistration === false) {
            setShowRegClosedModal(true);
            return;
        }
        setAuthMode('signup');
    };

    const handlePasswordReset = async (email) => {
        await sendPasswordReset(email);
        setAuthMode('login');
    };

    const handleBackToLoginFromVerify = async () => {
        await signOut();
        setAuthMode('login');
    };

    const currentHeader = HEADER_COPY[authMode] || HEADER_COPY.login;

    const renderForm = () => {
        switch (authMode) {
            case 'verify':
                return (
                    <EmailVerificationCard
                        email={verifyState.email}
                        mode={verifyState.mode}
                        onCheckVerified={checkEmailVerification}
                        onResendEmail={resendVerificationEmail}
                        onBackToLogin={handleBackToLoginFromVerify}
                    />
                );
            case 'signup':
                return (
                    <SignupForm
                        onSubmit={handleEmailSignup}
                        onGoogleSignIn={handleGoogleSignIn}
                        isLoading={busy}
                        onSwitchToLogin={() => setAuthMode('login')}
                    />
                );
            case 'forgot':
                return (
                    <ForgotPasswordForm
                        onSubmit={handlePasswordReset}
                        isLoading={busy}
                        onSwitchToLogin={() => setAuthMode('login')}
                    />
                );
            case 'login':
            default:
                return (
                    <LoginForm
                        onSubmit={handleEmailLogin}
                        onGoogleSignIn={handleGoogleSignIn}
                        isLoading={busy}
                        onSwitchToSignup={handleSwitchToSignup}
                        onSwitchToForgotPassword={() => setAuthMode('forgot')}
                    />
                );
        }
    };

    return (
        <div className={styles.authPageContainer}>
            {busy && <Spinner />}

            <div className={styles.ambientLayer} aria-hidden="true">
                <div className={`${styles.ambientOrb} ${styles.orbOne}`} />
                <div className={`${styles.ambientOrb} ${styles.orbTwo}`} />
            </div>

            <div className={styles.authCard}>
                <Link to="/" className={styles.brandMark} aria-label="Kembali ke beranda QuizPride">
                    <img
                        src="/quizpride-logo.png"
                        alt="QuizPride"
                        className={styles.brandLogo}
                    />
                </Link>

                {maintenanceMode && (
                    <div className={styles.maintenanceNotice} role="status">
                        <FaScrewdriverWrench aria-hidden="true" />
                        <span>Aplikasi sedang pemeliharaan. Hanya akun Admin yang dapat masuk.</span>
                    </div>
                )}

                <div key={authMode} className={styles.modeTransition}>
                    {authMode !== 'verify' && (
                        <div className={styles.authHeader}>
                            <h1>{currentHeader.title}</h1>
                            <p>{currentHeader.subtitle}</p>
                        </div>
                    )}

                    {renderForm()}
                </div>

                {authMode === 'login' && (
                    <p className={styles.footerText}>
                        Dengan melanjutkan, Anda menyetujui Ketentuan Layanan &amp; Kebijakan Privasi kami.
                    </p>
                )}
            </div>

            <RegistrationClosedModal
                open={showRegClosedModal}
                onClose={() => setShowRegClosedModal(false)}
                onBackToLogin={() => setAuthMode('login')}
            />
        </div>
    );
};

export default AuthPage;
