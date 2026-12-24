// client/src/pages/VerificationPage.jsx

import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import EmailVerificationCard from '../components/ui/EmailVerificationCard';
import styles from './AuthPage.module.css';

const VerificationPage = () => {
    const { currentUser, checkEmailVerification, resendVerificationEmail, signOut } = useAuth();
    const navigate = useNavigate();

    const handleBackToLogin = async () => {
        await signOut();
        navigate('/auth');
    };

    return (
        <div className={styles.authPageContainer}>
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

                <EmailVerificationCard
                    email={currentUser?.email || 'email kamu'}
                    mode="login"
                    onCheckVerified={checkEmailVerification}
                    onResendEmail={resendVerificationEmail}
                    onBackToLogin={handleBackToLogin}
                />
            </div>
        </div>
    );
};

export default VerificationPage;
