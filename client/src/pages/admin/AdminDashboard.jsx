// client/src/pages/admin/AdminDashboard.jsx
// Halaman utama Admin Panel: grid statistik, grafik interaktif (SVG responsif),
// kontrol cepat aplikasi, dan daftar aktivitas terbaru menggunakan data dummy lokal.

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ADMIN_KPIS,
  WEEKLY_ACTIVITY_DATA,
  SUBJECT_STATS_DATA,
  INITIAL_SYSTEM_CONTROLS,
  INITIAL_RECENT_ACTIVITIES,
} from '../../data/adminDummyData';
import { fetchMateriSummaryStats, formatFirestoreError } from '../../services/materiAdminService';
import {
  fetchUsersSummaryStats,
  formatUserFirestoreError,
} from '../../services/userAdminService';
import styles from './AdminDashboard.module.css';
import {
  FaUsers,
  FaUserCheck,
  FaBookOpen,
  FaCircleQuestion,
  FaArrowRight,
  FaChartLine,
  FaSliders,
  FaClockRotateLeft,
} from 'react-icons/fa6';

const KPI_ICONS = {
  'total-users': FaUsers,
  'active-users': FaUserCheck,
  'total-materi': FaBookOpen,
  'total-quiz': FaCircleQuestion,
};

const formatNumber = (num) => new Intl.NumberFormat('id-ID').format(num);

// Grafik Area/Garis SVG responsif dengan tooltip hover/klik
const ActivityLineChart = ({ data }) => {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const width = 640;
  const height = 220;
  const pad = { top: 20, right: 20, bottom: 34, left: 42 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = Math.max(...data.flatMap((d) => [d.aktif, d.kuis])) * 1.15;
  const stepX = data.length > 1 ? plotW / (data.length - 1) : plotW;

  const toX = (i) => pad.left + i * stepX;
  const toY = (v) => pad.top + plotH - (v / maxVal) * plotH;

  const buildPath = (key) =>
    data
      .map((d, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(d[key]).toFixed(1)}`)
      .join(' ');

  const kuisLine = buildPath('kuis');
  const aktifLine = buildPath('aktif');
  const kuisArea = `${kuisLine} L ${toX(data.length - 1).toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${toX(0).toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`;

  const gridTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxVal * t));
  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : data[data.length - 1];

  return (
    <div className={styles.chartWrap}>
      <div className={styles.chartSummaryRow}>
        <div className={styles.legendGroup}>
          <span className={styles.legendItem}>
            <span className={`${styles.legendSwatch} ${styles.swatchQuiz}`} />
            Kuis Selesai
          </span>
          <span className={styles.legendItem}>
            <span className={`${styles.legendSwatch} ${styles.swatchUsers}`} />
            Pengguna Aktif
          </span>
        </div>
        <div className={styles.chartReadout}>
          <strong>{activePoint.day}</strong>
          <span aria-hidden="true">·</span>
          <span>{formatNumber(activePoint.kuis)} kuis</span>
          <span aria-hidden="true">·</span>
          <span>{formatNumber(activePoint.aktif)} aktif</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className={styles.lineChartSvg}
        role="img"
        aria-label="Grafik aktivitas mingguan kuis selesai dan pengguna aktif"
      >
        <defs>
          <linearGradient id="qpAdminQuizFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--primary-color)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--primary-color)" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Garis grid horizontal */}
        {gridTicks.map((tick) => {
          const y = toY(tick);
          return (
            <g key={tick}>
              <line
                x1={pad.left}
                y1={y}
                x2={width - pad.right}
                y2={y}
                className={styles.gridLine}
              />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" className={styles.axisLabel}>
                {tick}
              </text>
            </g>
          );
        })}

        {/* Area & Garis Kuis */}
        <path d={kuisArea} fill="url(#qpAdminQuizFill)" />
        <path d={kuisLine} fill="none" className={styles.quizLine} />

        {/* Garis Pengguna Aktif */}
        <path d={aktifLine} fill="none" className={styles.usersLine} />

        {/* Indikator Hover & Label Hari */}
        {data.map((d, i) => {
          const x = toX(i);
          const isHovered = hoveredIdx === i;
          return (
            <g
              key={d.day}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => setHoveredIdx(i)}
              style={{ cursor: 'pointer' }}
            >
              <rect
                x={x - stepX / 2}
                y={pad.top}
                width={stepX}
                height={plotH + pad.bottom}
                fill="transparent"
              />
              {isHovered && (
                <line
                  x1={x}
                  y1={pad.top}
                  x2={x}
                  y2={pad.top + plotH}
                  className={styles.hoverGuide}
                />
              )}
              <circle
                cx={x}
                cy={toY(d.kuis)}
                r={isHovered ? 5.5 : 3.5}
                className={styles.quizDot}
              />
              <circle
                cx={x}
                cy={toY(d.aktif)}
                r={isHovered ? 5.5 : 3.5}
                className={styles.usersDot}
              />
              <text
                x={x}
                y={height - 10}
                textAnchor="middle"
                className={`${styles.axisLabel} ${isHovered ? styles.axisLabelActive : ''}`}
              >
                {d.day}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

// Grafik Batang Horizontal per Mata Pelajaran (jumlah materi real dari Firestore)
const SubjectBarChart = ({ data, useMateriBars }) => {
  const safeData = data.length > 0 ? data : [];
  const maxVal = Math.max(
    1,
    ...safeData.map((item) => (useMateriBars ? item.materiCount : item.percobaan))
  );

  if (safeData.length === 0) {
    return (
      <div className={styles.barList}>
        <p className={styles.panelSub}>Belum ada data materi di Firestore.</p>
      </div>
    );
  }

  return (
    <div className={styles.barList}>
      {safeData.map((item) => {
        const currentVal = useMateriBars ? item.materiCount : item.percobaan;
        const pct = currentVal === 0 ? 0 : Math.max(8, Math.round((currentVal / maxVal) * 100));
        return (
          <div key={item.subject} className={styles.barRow}>
            <div className={styles.barMeta}>
              <span className={styles.barLabel}>{item.subject}</span>
              <span className={styles.barStats}>
                {useMateriBars
                  ? `${formatNumber(item.babCount)} bab · ${formatNumber(item.materiCount)} materi (${formatNumber(item.aktifCount)} aktif)`
                  : `${formatNumber(item.percobaan)} percobaan · Rata-rata ${item.rataSkor}`}
              </span>
            </div>
            <div className={styles.barTrack}>
              <div className={styles.barFill} style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
};

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [chartTab, setChartTab] = useState('mingguan'); // 'mingguan' | 'mapel'
  const [controls, setControls] = useState(INITIAL_SYSTEM_CONTROLS);
  const [materiStats, setMateriStats] = useState({
    loading: true,
    error: '',
    totalMapel: 0,
    totalBab: 0,
    totalMateri: 0,
    totalAktif: 0,
    totalDraft: 0,
    perMapel: [],
  });

  const [usersStats, setUsersStats] = useState({
    loading: true,
    error: '',
    totalUsers: 0,
    onlineUsers: 0,
    adminCount: 0,
    regularCount: 0,
    verifiedCount: 0,
    newThisWeek: 0,
  });

  useEffect(() => {
    let active = true;
    const loadDashboardStats = async () => {
      const [materiResult, usersResult] = await Promise.allSettled([
        fetchMateriSummaryStats(),
        fetchUsersSummaryStats(),
      ]);
      if (!active) return;

      if (materiResult.status === 'fulfilled') {
        setMateriStats({
          loading: false,
          error: '',
          ...materiResult.value,
        });
      } else {
        console.error('Gagal memuat statistik materi:', materiResult.reason);
        setMateriStats((prev) => ({
          ...prev,
          loading: false,
          error: formatFirestoreError(materiResult.reason, 'Gagal memuat statistik materi.'),
        }));
      }

      if (usersResult.status === 'fulfilled') {
        setUsersStats({
          loading: false,
          error: '',
          ...usersResult.value,
        });
      } else {
        console.error('Gagal memuat statistik pengguna:', usersResult.reason);
        setUsersStats((prev) => ({
          ...prev,
          loading: false,
          error: formatUserFirestoreError(usersResult.reason, 'Gagal memuat statistik pengguna.'),
        }));
      }
    };

    loadDashboardStats();
    return () => {
      active = false;
    };
  }, []);

  const kpiCards = ADMIN_KPIS.map((kpi) => {
    if (kpi.id === 'total-users') {
      if (usersStats.loading) {
        return {
          ...kpi,
          value: null,
          displayValue: '...',
          delta: 'Menyinkronkan Firestore...',
          trend: 'neutral',
        };
      }
      if (usersStats.error) {
        return {
          ...kpi,
          value: null,
          displayValue: '—',
          delta: 'Gagal memuat data',
          trend: 'neutral',
        };
      }
      return {
        ...kpi,
        value: usersStats.totalUsers,
        displayValue: formatNumber(usersStats.totalUsers),
        delta: `${formatNumber(usersStats.adminCount)} admin · ${formatNumber(usersStats.newThisWeek)} baru 7 hari`,
        trend: usersStats.newThisWeek > 0 ? 'up' : 'neutral',
      };
    }

    if (kpi.id === 'active-users') {
      if (usersStats.loading) {
        return {
          ...kpi,
          value: null,
          displayValue: '...',
          delta: 'Menyinkronkan Firestore...',
          trend: 'neutral',
        };
      }
      if (usersStats.error) {
        return {
          ...kpi,
          value: null,
          displayValue: '—',
          delta: 'Gagal memuat data',
          trend: 'neutral',
        };
      }
      return {
        ...kpi,
        value: usersStats.onlineUsers,
        displayValue: formatNumber(usersStats.onlineUsers),
        delta: `${formatNumber(usersStats.verifiedCount)} akun terverifikasi`,
        trend: usersStats.onlineUsers > 0 ? 'up' : 'neutral',
      };
    }

    if (kpi.id !== 'total-materi') return kpi;
    if (materiStats.loading) {
      return {
        ...kpi,
        value: null,
        displayValue: '...',
        delta: 'Menyinkronkan Firestore...',
        trend: 'neutral',
      };
    }
    if (materiStats.error) {
      return {
        ...kpi,
        value: null,
        displayValue: '—',
        delta: 'Gagal memuat data',
        trend: 'neutral',
      };
    }
    return {
      ...kpi,
      value: materiStats.totalMateri,
      displayValue: formatNumber(materiStats.totalMateri),
      delta: `${formatNumber(materiStats.totalBab)} bab · ${formatNumber(materiStats.totalMapel)} mapel (${formatNumber(materiStats.totalAktif)} aktif)`,
      trend: materiStats.totalMateri > 0 ? 'up' : 'neutral',
    };
  });

  const liveMapelChartData = materiStats.perMapel.map((m) => ({
    subject: `${m.mapelNama} (${m.mapelId})`,
    babCount: m.babCount,
    materiCount: m.materiCount,
    aktifCount: m.aktifCount,
  }));

  const handleToggleControl = (id) => {
    const target = controls.find((ctrl) => ctrl.id === id);
    if (!target) return;
    const nextEnabled = !target.enabled;
    setControls((prev) =>
      prev.map((ctrl) => (ctrl.id === id ? { ...ctrl, enabled: nextEnabled } : ctrl))
    );
    toast.success(`${target.title} ${nextEnabled ? 'diaktifkan' : 'dinonaktifkan'} (mode dummy).`);
  };

  return (
    <div className={styles.dashboard}>
      {/* Intro Ringkas */}
      <section className={styles.headerBlock}>
        <div>
          <h1 className={styles.heading}>Ringkasan QuizPride</h1>
          <p className={styles.subheading}>
            Pantau statistik utama dan kelola aplikasi dengan cepat. Data Pengguna dan Materi sudah tersinkronisasi langsung dengan Firestore.
          </p>
        </div>
      </section>

      {/* Grid Statistik KPI */}
      <section className={styles.kpiGrid} aria-label="Statistik utama">
        {kpiCards.map((kpi) => {
          const Icon = KPI_ICONS[kpi.id] || FaUsers;
          const targetRoute =
            kpi.id === 'total-materi'
              ? '/admin/materi'
              : kpi.id === 'total-users' || kpi.id === 'active-users'
                ? '/admin/administrator'
                : null;
          const linkTitle =
            targetRoute === '/admin/materi'
              ? 'Buka halaman kelola materi'
              : targetRoute === '/admin/administrator'
                ? 'Buka halaman manajemen pengguna'
                : undefined;
          return (
            <article
              key={kpi.id}
              className={styles.kpiCard}
              onClick={targetRoute ? () => navigate(targetRoute) : undefined}
              style={targetRoute ? { cursor: 'pointer' } : undefined}
              title={linkTitle}
            >
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>{kpi.label}</span>
                <Icon className={styles.kpiIcon} aria-hidden="true" />
              </div>
              <div className={styles.kpiValue}>
                {kpi.displayValue !== undefined ? kpi.displayValue : formatNumber(kpi.value)}
              </div>
              <div className={`${styles.kpiDelta} ${kpi.trend === 'up' ? styles.deltaPositive : ''}`}>
                {kpi.delta}
              </div>
            </article>
          );
        })}
      </section>

      {/* Statistik Grafik */}
      <section className={styles.panel} aria-label="Statistik grafik">
        <div className={styles.panelHeader}>
          <div>
            <h2 className={styles.panelTitle}>
              <FaChartLine className={styles.panelTitleIcon} aria-hidden="true" />
              <span>Statistik &amp; Grafik</span>
            </h2>
            <p className={styles.panelSub}>
              {chartTab === 'mingguan'
                ? 'Tren pengguna aktif dan kuis selesai selama 7 hari terakhir (dummy)'
                : 'Jumlah bab dan materi per mata pelajaran dari Firestore'}
            </p>
          </div>
          <div className={styles.segmentedTabs} role="tablist" aria-label="Pilih tampilan grafik">
            <button
              type="button"
              role="tab"
              aria-selected={chartTab === 'mingguan'}
              className={`${styles.tabBtn} ${chartTab === 'mingguan' ? styles.tabBtnActive : ''}`}
              onClick={() => setChartTab('mingguan')}
            >
              7 Hari
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={chartTab === 'mapel'}
              className={`${styles.tabBtn} ${chartTab === 'mapel' ? styles.tabBtnActive : ''}`}
              onClick={() => setChartTab('mapel')}
            >
              Per Mapel
            </button>
          </div>
        </div>

        {chartTab === 'mingguan' ? (
          <ActivityLineChart data={WEEKLY_ACTIVITY_DATA} />
        ) : materiStats.loading ? (
          <p className={styles.panelSub}>Memuat data materi per mapel...</p>
        ) : materiStats.error ? (
          <p className={styles.panelSub}>{materiStats.error}</p>
        ) : (
          <SubjectBarChart
            data={liveMapelChartData.length > 0 ? liveMapelChartData : SUBJECT_STATS_DATA}
            useMateriBars={liveMapelChartData.length > 0}
          />
        )}
      </section>

      {/* Baris Bawah: Kontrol Cepat & Aktivitas Terbaru */}
      <div className={styles.lowerGrid}>
        <section className={styles.panel} aria-label="Kontrol cepat">
          <div className={styles.panelHeader}>
            <div>
              <h2 className={styles.panelTitle}>
                <FaSliders className={styles.panelTitleIcon} aria-hidden="true" />
                <span>Kontrol Cepat</span>
              </h2>
              <p className={styles.panelSub}>Sakelar fitur utama aplikasi (simulasi dummy)</p>
            </div>
          </div>

          <div className={styles.controlList}>
            {controls.map((ctrl) => (
              <div key={ctrl.id} className={styles.controlRow}>
                <div className={styles.controlCopy}>
                  <span className={styles.controlTitle}>{ctrl.title}</span>
                  <span className={styles.controlDesc}>{ctrl.description}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={ctrl.enabled}
                  aria-label={ctrl.title}
                  onClick={() => handleToggleControl(ctrl.id)}
                  className={`${styles.switchBtn} ${ctrl.enabled ? styles.switchOn : ''}`}
                >
                  <span className={styles.switchThumb} />
                </button>
              </div>
            ))}
          </div>

          <div className={styles.quickLinks}>
            <button type="button" className={styles.quickLinkBtn} onClick={() => navigate('/admin/administrator')}>
              <span>Pengguna</span>
              <FaArrowRight aria-hidden="true" />
            </button>
            <button type="button" className={styles.quickLinkBtn} onClick={() => navigate('/admin/materi')}>
              <span>Materi</span>
              <FaArrowRight aria-hidden="true" />
            </button>
            <button type="button" className={styles.quickLinkBtn} onClick={() => navigate('/admin/quiz')}>
              <span>Kuis</span>
              <FaArrowRight aria-hidden="true" />
            </button>
            <button type="button" className={styles.quickLinkBtn} onClick={() => navigate('/admin/setting')}>
              <span>Pengaturan</span>
              <FaArrowRight aria-hidden="true" />
            </button>
          </div>
        </section>

        <section className={styles.panel} aria-label="Aktivitas terbaru">
          <div className={styles.panelHeader}>
            <div>
              <h2 className={styles.panelTitle}>
                <FaClockRotateLeft className={styles.panelTitleIcon} aria-hidden="true" />
                <span>Aktivitas Terbaru</span>
              </h2>
              <p className={styles.panelSub}>Ringkasan kejadian terbaru di aplikasi</p>
            </div>
          </div>

          <ul className={styles.activityList}>
            {INITIAL_RECENT_ACTIVITIES.map((act) => (
              <li key={act.id} className={styles.activityItem}>
                <span className={styles.activityTitle}>{act.title}</span>
                <span className={styles.activityMeta}>{act.meta}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
};

export default AdminDashboard;
