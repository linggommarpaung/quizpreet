// client/src/components/ui/ForgotPasswordForm.jsx

import React, { useState } from 'react';
import styles from './LoginForm.module.css';

const ForgotPasswordForm = ({ onSubmit, isLoading, onSwitchToLogin }) => {
    const [email, setEmail] = useState('');

    const handleSubmit = (e) => {
        e.preventDefault();
        onSubmit(email);
    };

    return (
        <form onSubmit={handleSubmit} className={styles.formContainer}>
            <div className={styles.inputGroup}>
                <label htmlFor="forgot-email">Email</label>
                <input
                    type="email"
                    id="forgot-email"
                    placeholder="contoh@gmail.com"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                />
            </div>

            <button type="submit" disabled={isLoading} className={styles.submitButton}>
                {isLoading ? 'Mengirim...' : 'Kirim Link Reset'}
            </button>

            <p className={styles.switchText}>
                Ingat password Anda?{' '}
                <button type="button" onClick={onSwitchToLogin} className={styles.switchLink}>
                    Login
                </button>
            </p>
        </form>
    );
};

export default ForgotPasswordForm;
