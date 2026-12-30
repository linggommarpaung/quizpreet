// client/src/pages/admin/AdminDashboard.jsx
// Halaman utama Admin Panel: KPI real-time, grafik Total & Pengguna Aktif real-time dari Firestore,
// kontrol cepat sistem (Maintenance, Pendaftaran Baru, Chat Global), dan riwayat aktivitas real dari Firestore.

import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, onSnapshot } from 'firebase/firestore';
import toast from 'react-hot-toast';
import { db } from '../../config/firebaseConfig';
import { ADMIN_KPIS, SUBJECT_STATS_DATA } from '../../data/adminDummyData';
import { useAppSettings } from '../../contexts/AppSettingsContext';
import { useSocket } from '../../contexts/SocketContext';
import {
  SYSTEM_CONTROL_META,
  subscribeAdminActivityLog,
  formatRelativeTimeId,
} from '../../services/appSettingsService';
import { fetchMateriSummaryStats, formatFirestoreError } from '../../services/materiAdminService';
import { fetchQuizSummaryStats, formatQuizFirestoreError } from '../../services/quizAdminService';
import { formatUserFirestoreError } from '../../services/userAdminService';
import { isUserPresenceOnline, toPresenceMillis } from '../../utils/presence';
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
  FaUserPlus,
  FaScrewdriverWrench,
} from 'react-icons/fa6';

const KPI_ICONS = {
  'total-users': FaUsers,
  'active-users': FaUserCheck,
  'total-materi': FaBookOpen,
  'total-quiz': FaCircleQuestion,
};

const DAY_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const DAY_MS = 24 * 60 * 60 * 1000;

const formatNumber = (num) => new Intl.NumberFormat('id-ID').format(num);

const buildLast7DaysUserChart = (users = [], onlineUserIds = [], nowMs = Date.now()) => {
  const today = new Date(nowMs);
  today.setHours(0, 0, 0, 0);
  const todayStartMs = today.getTime();

  const userTimestamps = users.map((u) => {
    const createdAtMs = toPresenceMillis(u.createdAt);
    const lastSeenMs = toPresenceMillis(u.lastSeen || u.lastSeenMs);
    const isOnlineNow = isUserPresenceOnline(u, onlineUserIds, nowMs);
    return { createdAtMs, lastSeenMs, isOnlineNow };
  });

  const liveOnlineCount = userTimestamps.filter((u) => u.isOnlineNow).length;

  const points = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dayStartMs = todayStartMs - offset * DAY_MS;
    const dayEndMs = dayStartMs + DAY_MS - 1;
    const d = new Date(dayStartMs);
    const isToday = offset === 0;
    const label = isToday ? 'Hari ini' : `${DAY_SHORT_ID[d.getDay()]} ${d.getDate()}`;

    const total = userTimestamps.filter(
      (u) => u.createdAtMs === 0 || u.createdAtMs <= dayEndMs
    ).length;

    const activeCount = userTimestamps.filter((u) => {
      if (isToday && u.isOnlineNow) return true;
      return u.lastSeenMs >= dayStartMs && u.lastSeenMs <= dayEndMs;
    }).length;

    points.push({
      key: `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`,
      day: label,
      shortDay: isToday ? 'Hari ini' : DAY_SHORT_ID[d.getDay()],
      total,
      aktif: isToday ? Math.max(activeCount, liveOnlineCount) : activeCount,
      isToday,
    });
  }

  return { points, liveOnlineCount };
};

// Grafik Area/Garis SVG responsif: Total Pengguna & Pengguna Aktif (real-time Firestore)
const ActivityLineChart = ({ data, liveOnlineCount = 0, loading = false, error = '' }) => {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (loading) {
    return (
      <div className={styles.chartWrap}>
        <p className={styles.panelSub}>Menyinkronkan grafik pengguna real-time dari Firestore...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.chartWrap}>
        <p className={styles.panelSub}>{error}</p>
      </div>
    );
  }

  const width = 640;
  const height = 220;
  const pad = { top: 20, right: 20, bottom: 34, left: 42 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const rawMax = Math.max(1, ...data.flatMap((d) => [d.total, d.aktif]));
  const maxVal = Math.max(4, Math.ceil(rawMax * 1.18));
  const stepX = data.length > 1 ? plotW / (data.length - 1) : plotW;

  const toX = (i) => pad.left + i * stepX;
  const toY = (v) => pad.top + plotH - (v / maxVal) * plotH;

  const buildPath = (key) =>
    data
      .map((d, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(d[key]).toFixed(1)}`)
      .join(' ');

  const totalLine = buildPath('total');
  const aktifLine = buildPath('aktif');
  const totalArea = `${totalLine} L ${toX(data.length - 1).toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${toX(0).toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`;

  const gridTicks = Array.from(
    new Set([0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxVal * t)))
  );
  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : data[data.length - 1];

  return (
    <div className={styles.chartWrap}>
      <div className={styles.chartSummaryRow}>
        <div className={styles.legendGroup}>
          <span className={styles.legendItem}>
            <span className={`${styles.legendSwatch} ${styles.swatchQuiz}`} />
            Total Pengguna
          </span>
          <span className={styles.legendItem}>
            <span className={`${styles.legendSwatch} ${styles.swatchUsers}`} />
            Pengguna Aktif
          </span>
          <span className={styles.liveTag}>
            <span className={styles.liveDot} aria-hidden="true" />
            Live: {formatNumber(liveOnlineCount)} online
          </span>
        </div>
        {activePoint && (
          <div className={styles.chartReadout}>
            <strong>{activePoint.day}</strong>
            <span aria-hidden="true">·</span>
            <span>{formatNumber(activePoint.total)} total</span>
            <span aria-hidden="true">·</span>
            <span>{formatNumber(activePoint.aktif)} aktif</span>
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className={styles.lineChartSvg}
        role="img"
        aria-label="Grafik real-time total pengguna dan pengguna aktif selama 7 hari terakhir"
      >
        <defs>
          <linearGradient id="qpAdminUsersFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--primary-color)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--primary-color)" stopOpacity="0.01" />
          </linearGradient>
        </defs>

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

        <path d={totalArea} fill="url(#qpAdminUsersFill)" />
        <path d={totalLine} fill="none" className={styles.quizLine} />
        <path d={aktifLine} fill="none" className={styles.usersLine} />

        {data.map((d, i) => {
          const x = toX(i);
          const isHovered = hoveredIdx === i;
          return (
            <g
              key={d.key}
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
                cy={toY(d.total)}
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
                {d.shortDay}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

// Grafik Batang Horizontal per Mata Pelajaran (jumlah materi & kuis real dari Firestore)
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
                  ? `${formatNumber(item.babCount)} bab · ${formatNumber(item.materiCount)} materi · ${formatNumber(item.quizCount || 0)} kuis (${formatNumber(item.paketCount || 0)} paket)`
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
  const { controls: systemControls, settingsLoading, updateControl } = useAppSettings() || {};
  const { onlineUserIds = [] } = useSocket() || {};

  const [chartTab, setChartTab] = useState('mingguan'); // 'mingguan' | 'mapel'
  const [savingControlId, setSavingControlId] = useState(null);
  const [presenceNow, setPresenceNow] = useState(() => Date.now());

  const [liveUsers, setLiveUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState('');
  const [adminLogs, setAdminLogs] = useState([]);
  const [logsLoading, setLogsLoading] = useState(true);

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

  const [quizStats, setQuizStats] = useState({
    loading: true,
    error: '',
    totalMapel: 0,
    totalPaket: 0,
    totalQuiz: 0,
    totalAktif: 0,
    totalDraft: 0,
    perMapel: [],
  });

  // Perbarui evaluasi status online & timestamp relatif secara berkala
  useEffect(() => {
    const timer = window.setInterval(() => {
      setPresenceNow(Date.now());
    }, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  // Langganan real-time seluruh koleksi users untuk KPI, grafik 7 hari, dan histori pendaftaran
  useEffect(() => {
    setUsersLoading(true);
    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setLiveUsers(list);
        setUsersError('');
        setUsersLoading(false);
      },
      (err) => {
        console.error('Gagal menyinkronkan pengguna secara real-time:', err);
        setUsersError(formatUserFirestoreError(err, 'Gagal memuat statistik pengguna.'));
        setUsersLoading(false);
      }
    );

    return () => unsubUsers();
  }, []);

  // Langganan real-time riwayat perubahan kontrol admin
  useEffect(() => {
    setLogsLoading(true);
    const unsubLogs = subscribeAdminActivityLog(
      (items) => {
        setAdminLogs(items);
        setLogsLoading(false);
      },
      () => {
        setLogsLoading(false);
      }
    );
    return () => unsubLogs();
  }, []);

  // Muat ringkasan statistik materi & kuis dari Firestore
  useEffect(() => {
    let active = true;
    const loadContentStats = async () => {
      const [materiResult, quizResult] = await Promise.allSettled([
        fetchMateriSummaryStats(),
        fetchQuizSummaryStats(),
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

      if (quizResult.status === 'fulfilled') {
        setQuizStats({
          loading: false,
          error: '',
          ...quizResult.value,
        });
      } else {
        console.error('Gagal memuat statistik quiz:', quizResult.reason);
        setQuizStats((prev) => ({
          ...prev,
          loading: false,
          error: formatQuizFirestoreError(quizResult.reason, 'Gagal memuat statistik quiz.'),
        }));
      }
    };

    loadContentStats();
    return () => {
      active = false;
    };
  }, []);

  // Hitung KPI pengguna & data grafik real-time
  const usersStats = useMemo(() => {
    const today = new Date(presenceNow);
    today.setHours(0, 0, 0, 0);
    const weekStartMs = today.getTime() - 6 * DAY_MS;

    let onlineUsers = 0;
    let adminCount = 0;
    let verifiedCount = 0;
    let newThisWeek = 0;

    liveUsers.forEach((u) => {
      if (isUserPresenceOnline(u, onlineUserIds, presenceNow)) onlineUsers += 1;
      if (u.role === 'admin') adminCount += 1;
      if (u.emailVerified) verifiedCount += 1;
      const createdAtMs = toPresenceMillis(u.createdAt);
      if (createdAtMs >= weekStartMs) newThisWeek += 1;
    });

    return {
      loading: usersLoading,
      error: usersError,
      totalUsers: liveUsers.length,
      onlineUsers,
      adminCount,
      verifiedCount,
      newThisWeek,
    };
  }, [liveUsers, onlineUserIds, presenceNow, usersLoading, usersError]);

  const weeklyChart = useMemo(
    () => buildLast7DaysUserChart(liveUsers, onlineUserIds, presenceNow),
    [liveUsers, onlineUserIds, presenceNow]
  );

  // Gabungkan riwayat real Firestore: perubahan pengaturan admin + pendaftaran pengguna terbaru
  const recentActivities = useMemo(() => {
    const settingEntries = adminLogs.map((log) => ({
      id: log.id,
      title: log.title,
      meta: `${log.meta} · ${formatRelativeTimeId(log.createdAtMs, presenceNow)}`,
      type: log.type || 'setting',
      createdAtMs: log.createdAtMs || 0,
    }));

    const userEntries = liveUsers
      .map((u) => {
        const createdAtMs = toPresenceMillis(u.createdAt);
        if (!createdAtMs) return null;
        const displayName = u.name || u.username || u.email || 'Pengguna';
        const roleLabel = u.role === 'admin' ? 'Admin' : 'Pengguna baru';
        return {
          id: `user-join-${u.id}`,
          title: `${displayName} bergabung di QuizPride`,
          meta: `${roleLabel} · ${formatRelativeTimeId(createdAtMs, presenceNow)}`,
          type: 'user',
          createdAtMs,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, 8);

    return [...settingEntries, ...userEntries]
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, 10);
  }, [adminLogs, liveUsers, presenceNow]);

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
        delta: `Online live · ${formatNumber(usersStats.verifiedCount)} terverifikasi`,
        trend: usersStats.onlineUsers > 0 ? 'up' : 'neutral',
      };
    }

    if (kpi.id === 'total-quiz') {
      if (quizStats.loading) {
        return {
          ...kpi,
          value: null,
          displayValue: '...',
          delta: 'Menyinkronkan Firestore...',
          trend: 'neutral',
        };
      }
      if (quizStats.error) {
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
        value: quizStats.totalQuiz,
        displayValue: formatNumber(quizStats.totalQuiz),
        delta: `${formatNumber(quizStats.totalPaket)} paket · ${formatNumber(quizStats.totalMapel)} mapel (${formatNumber(quizStats.totalAktif)} aktif)`,
        trend: quizStats.totalQuiz > 0 ? 'up' : 'neutral',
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

  const liveMapelChartData = (() => {
    const mapById = new Map();
    materiStats.perMapel.forEach((m) => {
      mapById.set(m.mapelId, {
        mapelId: m.mapelId,
        subject: `${m.mapelNama} (${m.mapelId})`,
        babCount: m.babCount,
        materiCount: m.materiCount,
        aktifCount: m.aktifCount,
        paketCount: 0,
        quizCount: 0,
      });
    });
    quizStats.perMapel.forEach((q) => {
      const existing = mapById.get(q.mapelId);
      if (existing) {
        existing.paketCount = q.paketCount;
        existing.quizCount = q.quizCount;
      } else {
        mapById.set(q.mapelId, {
          mapelId: q.mapelId,
          subject: `${q.mapelNama} (${q.mapelId})`,
          babCount: 0,
          materiCount: 0,
          aktifCount: 0,
          paketCount: q.paketCount,
          quizCount: q.quizCount,
        });
      }
    });
    return Array.from(mapById.values());
  })();

  const handleToggleControl = async (id) => {
    const meta = SYSTEM_CONTROL_META.find((item) => item.id === id);
    if (!meta || savingControlId) return;
    const currentVal = Boolean(systemControls?.[id]);
    const nextVal = !currentVal;

    setSavingControlId(id);
    try {
      await updateControl(id, nextVal);
      toast.success(
        `${meta.title} ${nextVal ? 'diaktifkan' : 'dinonaktifkan'} dan langsung berlaku.`
      );
    } catch (err) {
      console.error('Gagal memperbarui kontrol sistem:', err);
      toast.error(
        err?.code === 'permission-denied'
          ? 'Izin admin ditolak saat menyimpan pengaturan.'
          : 'Gagal menyimpan perubahan pengaturan.'
      );
    } finally {
      setSavingControlId(null);
    }
  };

  return (
    <div className={styles.dashboard}>
      {/* Intro Ringkas */}
      <section className={styles.headerBlock}>
        <div>
          <h1 className={styles.heading}>Ringkasan QuizPride</h1>
          <p className={styles.subheading}>
            Pantau statistik pengguna real-time, grafik aktivitas, kontrol sistem, dan riwayat langsung dari Firestore.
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
              : kpi.id === 'total-quiz'
                ? '/admin/quiz'
                : kpi.id === 'total-users' || kpi.id === 'active-users'
                  ? '/admin/administrator'
                  : null;
          const linkTitle =
            targetRoute === '/admin/materi'
              ? 'Buka halaman kelola materi'
              : targetRoute === '/admin/quiz'
                ? 'Buka halaman kelola quiz'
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
                ? 'Pertumbuhan total pengguna & pengguna aktif selama 7 hari terakhir (real-time Firestore)'
                : 'Jumlah bab, materi, paket, dan kuis per mata pelajaran dari Firestore'}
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
          <ActivityLineChart
            data={weeklyChart.points}
            liveOnlineCount={weeklyChart.liveOnlineCount}
            loading={usersLoading}
            error={usersError}
          />
        ) : materiStats.loading && quizStats.loading ? (
          <p className={styles.panelSub}>Memuat data materi &amp; kuis per mapel...</p>
        ) : materiStats.error && quizStats.error ? (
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
              <p className={styles.panelSub}>
                Tersinkronisasi real-time ke seluruh pengguna melalui Firestore
              </p>
            </div>
          </div>

          <div className={styles.controlList}>
            {SYSTEM_CONTROL_META.map((ctrl) => {
              const enabled = Boolean(systemControls?.[ctrl.id]);
              const isBusy = savingControlId === ctrl.id || settingsLoading;
              const isWarningActive = ctrl.id === 'maintenanceMode' && enabled;

              return (
                <div key={ctrl.id} className={styles.controlRow}>
                  <div className={styles.controlCopy}>
                    <span className={styles.controlTitle}>
                      {ctrl.title}
                      {isWarningActive && (
                        <span className={styles.warningPill}>Aktif</span>
                      )}
                    </span>
                    <span className={styles.controlDesc}>{ctrl.description}</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={ctrl.title}
                    disabled={isBusy}
                    onClick={() => handleToggleControl(ctrl.id)}
                    className={`${styles.switchBtn} ${enabled ? styles.switchOn : ''} ${
                      isWarningActive ? styles.switchWarning : ''
                    } ${isBusy ? styles.switchBusy : ''}`}
                  >
                    <span className={styles.switchThumb} />
                  </button>
                </div>
              );
            })}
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
              <p className={styles.panelSub}>
                Riwayat real-time perubahan pengaturan &amp; pendaftaran pengguna
              </p>
            </div>
          </div>

          {logsLoading && usersLoading ? (
            <p className={styles.panelSub}>Memuat riwayat aktivitas dari Firestore...</p>
          ) : recentActivities.length === 0 ? (
            <p className={styles.panelSub}>Belum ada aktivitas tercatat di Firestore.</p>
          ) : (
            <ul className={styles.activityList}>
              {recentActivities.map((act) => {
                const Icon = act.type === 'user' ? FaUserPlus : FaScrewdriverWrench;
                return (
                  <li key={act.id} className={styles.activityItemRow}>
                    <span
                      className={`${styles.activityIconWrap} ${
                        act.type === 'user' ? styles.activityIconUser : styles.activityIconSetting
                      }`}
                      aria-hidden="true"
                    >
                      <Icon size={12} />
                    </span>
                    <div className={styles.activityItemBody}>
                      <span className={styles.activityTitle}>{act.title}</span>
                      <span className={styles.activityMeta}>{act.meta}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};

export default AdminDashboard;
