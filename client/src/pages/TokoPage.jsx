// client/src/pages/TokoPage.jsx
// Halaman Toko (placeholder sementara yang dibuka saat mengklik kartu Koin di Dashboard).

import React, { useEffect } from 'react';
import { useNavigate, useLocation, useOutletContext } from 'react-router-dom';
import { FaArrowLeft, FaCoins, FaStore } from 'react-icons/fa6';
import { useAuth } from '../contexts/AuthContext';
import styles from './TokoPage.module.css';

const TokoPage = () => {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const outletContext = useOutletContext() || {};
  const { setHideBottomNav } = outletContext;

  const userCoins = currentUser?.koin ?? currentUser?.coins ?? currentUser?.diamonds ?? 0;

  useEffect(() => {
    if (!setHideBottomNav) return undefined;
    setHideBottomNav(true);
    return () => setHideBottomNav(false);
  }, [setHideBottomNav]);

  const handleBack = () => {
    if (location.state?.backTo) {
      navigate(location.state.backTo);
      return;
    }
    navigate('/dashboard');
  };

  return (
    <div className={styles.tokoContainer}>
      <header className={styles.tokoHeader}>
        <button
          type="button"
          className={styles.backIconBtn}
          onClick={handleBack}
          aria-label="Kembali"
          title="Kembali"
        >
          <FaArrowLeft aria-hidden="true" />
        </button>

        <h1 className={styles.headerTitle}>Toko</h1>

        <div className={styles.coinChip} aria-label={`Saldo ${userCoins} koin`}>
          <FaCoins aria-hidden="true" />
          <span>{Number(userCoins).toLocaleString('id-ID')}</span>
        </div>
      </header>

      <section className={styles.comingSoonCard}>
        <span className={styles.storeIconBadge} aria-hidden="true">
          <FaStore />
        </span>
        <h2>Toko Segera Hadir</h2>
        <p>
          Kumpulkan koin dari belajar dan kuis. Nantinya koin Anda dapat ditukarkan dengan item menarik di sini.
        </p>
      </section>
    </div>
  );
};

export default TokoPage;
