// client/src/data/adminDummyData.js
// Data dummy sementara untuk seluruh halaman Admin Panel (tanpa koneksi Firestore).
// Nantinya mudah diganti langsung ke query Firestore setelah struktur data final diberikan.

export const ADMIN_KPIS = [
  {
    id: 'total-users',
    label: 'Total Pengguna',
    value: 1284,
    format: 'number',
    delta: '+12,4% minggu ini',
    trend: 'up',
  },
  {
    id: 'active-users',
    label: 'Pengguna Aktif',
    value: 342,
    format: 'number',
    delta: 'Hari ini · +8,1%',
    trend: 'up',
  },
  {
    id: 'total-materi',
    label: 'Total Materi',
    value: 48,
    format: 'number',
    delta: '5 mata pelajaran',
    trend: 'neutral',
  },
  {
    id: 'total-quiz',
    label: 'Total Kuis',
    value: 76,
    format: 'number',
    delta: '2.940 percobaan',
    trend: 'up',
  },
];

export const WEEKLY_ACTIVITY_DATA = [
  { day: 'Sen', aktif: 215, kuis: 310 },
  { day: 'Sel', aktif: 268, kuis: 392 },
  { day: 'Rab', aktif: 244, kuis: 356 },
  { day: 'Kam', aktif: 312, kuis: 448 },
  { day: 'Jum', aktif: 296, kuis: 420 },
  { day: 'Sab', aktif: 364, kuis: 538 },
  { day: 'Min', aktif: 342, kuis: 476 },
];

export const SUBJECT_STATS_DATA = [
  { subject: 'Matematika', materi: 12, kuis: 20, percobaan: 840, rataSkor: 78 },
  { subject: 'IPA (Sains)', materi: 11, kuis: 18, percobaan: 715, rataSkor: 82 },
  { subject: 'IPS (Sosial)', materi: 9, kuis: 14, percobaan: 510, rataSkor: 76 },
  { subject: 'B. Inggris', materi: 8, kuis: 13, percobaan: 485, rataSkor: 85 },
  { subject: 'B. Indonesia', materi: 8, kuis: 11, percobaan: 390, rataSkor: 81 },
];

export const INITIAL_SYSTEM_CONTROLS = [
  {
    id: 'maintenanceMode',
    title: 'Mode Maintenance',
    description: 'Tutup sementara akses pengguna saat pembaruan aplikasi.',
    enabled: false,
  },
  {
    id: 'allowRegistration',
    title: 'Pendaftaran Baru',
    description: 'Izinkan pengguna baru membuat akun QuizPride.',
    enabled: true,
  },
  {
    id: 'aiAssistant',
    title: 'Dukungan AI Belajar',
    description: 'Aktifkan fitur bantu jawab & jelaskan materi dengan AI.',
    enabled: true,
  },
  {
    id: 'forumDiskusi',
    title: 'Forum & Diskusi',
    description: 'Izinkan obrolan komunitas dan diskusi soal antar siswa.',
    enabled: true,
  },
];

export const INITIAL_RECENT_ACTIVITIES = [
  {
    id: 'act-1',
    title: 'Raka Pratama mendaftar melalui Google',
    meta: 'Pengguna baru · 5 menit lalu',
    type: 'user',
  },
  {
    id: 'act-2',
    title: 'Kuis "Aljabar Linear #2" diselesaikan 38 siswa',
    meta: 'Matematika · 22 menit lalu',
    type: 'quiz',
  },
  {
    id: 'act-3',
    title: 'Materi "Sistem Tata Surya" diperbarui',
    meta: 'IPA (Sains) · 1 jam lalu',
    type: 'materi',
  },
  {
    id: 'act-4',
    title: 'Nadia Putri naik ke Level 12',
    meta: 'Peringkat #4 · 2 jam lalu',
    type: 'user',
  },
];

export const INITIAL_ADMIN_USERS = [
  {
    id: 'u-1',
    name: 'Raka Pratama',
    username: 'raka2041',
    email: 'raka.pratama@example.com',
    role: 'admin',
    level: 14,
    score: 3420,
    joinedAt: '12 Jan 2026',
  },
  {
    id: 'u-2',
    name: 'Nadia Putri',
    username: 'nadia8832',
    email: 'nadia.putri@example.com',
    role: 'regular',
    level: 12,
    score: 2980,
    joinedAt: '18 Jan 2026',
  },
  {
    id: 'u-3',
    name: 'Bima Saputra',
    username: 'bima4519',
    email: 'bima.saputra@example.com',
    role: 'regular',
    level: 9,
    score: 2150,
    joinedAt: '03 Feb 2026',
  },
  {
    id: 'u-4',
    name: 'Siti Rahma',
    username: 'siti7120',
    email: 'siti.rahma@example.com',
    role: 'regular',
    level: 8,
    score: 1840,
    joinedAt: '11 Feb 2026',
  },
  {
    id: 'u-5',
    name: 'Dimas Arya',
    username: 'dimas3390',
    email: 'dimas.arya@example.com',
    role: 'regular',
    level: 6,
    score: 1260,
    joinedAt: '27 Feb 2026',
  },
];

export const INITIAL_ADMIN_QUIZ = [
  {
    id: 'q-1',
    title: 'Tryout Matematika Dasar #1',
    subject: 'Matematika',
    questions: 25,
    attempts: 412,
    avgScore: 79,
    status: 'Aktif',
  },
  {
    id: 'q-2',
    title: 'Simulasi Olimpiade IPA: Energi',
    subject: 'IPA (Sains)',
    questions: 30,
    attempts: 358,
    avgScore: 83,
    status: 'Aktif',
  },
  {
    id: 'q-3',
    title: 'Kuis Cepat Ekonomi & Geografi',
    subject: 'IPS (Sosial)',
    questions: 20,
    attempts: 264,
    avgScore: 75,
    status: 'Aktif',
  },
  {
    id: 'q-4',
    title: 'Reading Comprehension Drill',
    subject: 'B. Inggris',
    questions: 20,
    attempts: 196,
    avgScore: 86,
    status: 'Draft',
  },
  {
    id: 'q-5',
    title: 'Latihan EYD & Kalimat Efektif',
    subject: 'B. Indonesia',
    questions: 15,
    attempts: 174,
    avgScore: 82,
    status: 'Aktif',
  },
];

export const INITIAL_APP_SETTINGS = {
  appName: 'QuizPride',
  tagline: 'Teman Belajar Online & Kuis Interaktif',
  supportEmail: 'admin@quizpride.id',
  dailyXpTarget: 250,
};

export const SUBJECT_OPTIONS = [
  'Matematika',
  'IPA (Sains)',
  'IPS (Sosial)',
  'B. Inggris',
  'B. Indonesia',
];
