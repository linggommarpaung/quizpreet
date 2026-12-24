// client/src/components/ui/EmailVerificationCard.jsx
// Card verifikasi email setelah pendaftaran atau saat login dengan email belum terverifikasi.

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { FaEnvelopeOpenText, FaArrowRight, FaRotateRight, FaSpinner } from 'react-icons/fa6';
import styles from './EmailVerificationCard.module.css';

const EmailVerificationCard = ({
    email,
    mode = 'signup', // 'signup' | 'login'
    onCheckVerified,
    onResendEmail,
    onBackToLogin
}) => {
    const [checking, setChecking] = useState(false);
    const [resending, setResending] = useState(false);

    const handleContinue = async () => {
        if (checking) return;
        setChecking(true);
        try {
            const isVerified = await onCheckVerified();
            if (!isVerified) {
                toast.error('Email belum terverifikasi. Klik link verifikasi di email kamu dulu, lalu tekan Lanjut.');
            }
        } finally {
            setChecking(false);
        }
    };

    const handleResend = async () => {
        if (resending) return;
        setResending(true);
        try {
            await onResendEmail();
        } finally {
            setResending(false);
        }
    };

    const isLoginUnverified = mode === 'login';

    return (
        <div className={styles.wrapper}>
            <div className={styles.iconBadge} aria-hidden="true">
                <FaEnvelopeOpenText />
            </div>

            <h2 className={styles.title}>
                {isLoginUnverified ? 'Verifikasi Email Dulu' : 'Email Verifikasi Terkirim'}
            </h2>

            <p className={styles.description}>
                {isLoginUnverified ? (
                    <>
                        Email <strong>{email}</strong> sebenarnya sudah terdaftar, tetapi belum diverifikasi.
                        Silakan klik link verifikasi di email kamu terlebih dahulu untuk bisa masuk.
                    </>
                ) : (
                    <>
                        Kami sudah mengirimkan link verifikasi ke <strong>{email}</strong>.
                        Klik link verifikasi di kotak masuk (atau folder spam), lalu tekan tombol <strong>Lanjut</strong>.
                    </>
                )}
            </p>

            <button
                type="button"
                className={styles.primaryBtn}
                onClick={handleContinue}
                disabled={checking}
            >
                {checking ? (
                    <>
                        <FaSpinner className={styles.spinner} /> Memeriksa...
                    </>
                ) : (
                    <>
                        Lanjut <FaArrowRight />
                    </>
                )}
            </button>

            <button
                type="button"
                className={styles.secondaryBtn}
                onClick={handleResend}
                disabled={resending}
            >
                <FaRotateRight className={resending ? styles.spinner : ''} />
                <span>{resending ? 'Mengirim...' : 'Kirim Ulang Email Verifikasi'}</span>
            </button>

            {onBackToLogin && (
                <button
                    type="button"
                    className={styles.backLinkBtn}
                    onClick={onBackToLogin}
                    disabled={checking}
                >
                    Kembali ke Login
                </button>
            )}
        </div>
    );
};

export default EmailVerificationCard;
