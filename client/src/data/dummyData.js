// client/src/data/dummyData.js
// Penyimpanan data dummy sementara di memori untuk seluruh collection
// selain `users`, `adminSetting`, dan `metadata`.
// Saat collection asli di Firestore sudah dibuat kembali, cukup ganti
// pemanggilan helper di sini kembali ke query Firestore.

const now = () => Date.now();

// =========================================================================
// 1. DUMMY `dailyPaths` (Kuis Harian & Paket Tema Kuis)
// =========================================================================
const initialDailyPaths = [
  {
    id: 'mtk-aljabar-dasar',
    mapel: 'mtk',
    mapelId: 'mtk',
    themeCode: 'Q1',
    themeNumber: 1,
    theme: 'Aljabar Dasar',
    showOn: '',
    createdAt: 1700000001000,
    units: [
      {
        unitId: 170000000101,
        unitTitle: 'Persamaan Linear Satu Variabel',
        questions: [
          {
            id: 1700000001001,
            text: 'Jika 2x + 4 = 12, maka nilai x adalah...',
            options: ['2', '4', '6', '8'],
            correctAnswer: 1,
            explanation: '2x = 12 - 4 = 8, sehingga x = 8 / 2 = 4.'
          },
          {
            id: 1700000001002,
            text: 'Nilai x yang memenuhi 3x - 5 = 10 adalah...',
            options: ['3', '4', '5', '6'],
            correctAnswer: 2,
            explanation: '3x = 15, maka x = 5.'
          }
        ]
      },
      {
        unitId: 170000000102,
        unitTitle: 'Operasi Bentuk Aljabar',
        questions: [
          {
            id: 1700000001003,
            text: 'Hasil dari 2(x + 3) + 4x adalah...',
            options: ['6x + 3', '6x + 6', '5x + 6', '8x + 3'],
            correctAnswer: 1,
            explanation: '2x + 6 + 4x = 6x + 6.'
          }
        ]
      }
    ]
  },
  {
    id: 'mtk-geometri-dasar',
    mapel: 'mtk',
    mapelId: 'mtk',
    themeCode: 'Q2',
    themeNumber: 2,
    theme: 'Geometri & Bangun Datar',
    showOn: '',
    createdAt: 1700000002000,
    units: [
      {
        unitId: 170000000201,
        unitTitle: 'Luas dan Keliling',
        questions: [
          {
            id: 1700000002001,
            text: 'Luas persegi dengan panjang sisi 8 cm adalah...',
            options: ['32 cm²', '48 cm²', '64 cm²', '72 cm²'],
            correctAnswer: 2,
            explanation: 'Luas persegi = s × s = 8 × 8 = 64 cm².'
          }
        ]
      }
    ]
  },
  {
    id: 'ipa-gerak-gaya',
    mapel: 'ipa',
    mapelId: 'ipa',
    themeCode: 'Q1',
    themeNumber: 1,
    theme: 'Gerak dan Gaya',
    showOn: '',
    createdAt: 1700000003000,
    units: [
      {
        unitId: 170000000301,
        unitTitle: 'Hukum Newton',
        questions: [
          {
            id: 1700000003001,
            text: 'Satuan gaya dalam Sistem Internasional (SI) adalah...',
            options: ['Joule', 'Watt', 'Newton', 'Pascal'],
            correctAnswer: 2,
            explanation: 'Gaya dinyatakan dalam satuan Newton (N).'
          }
        ]
      }
    ]
  },
  {
    id: 'ips-sejarah-nusantara',
    mapel: 'ips',
    mapelId: 'ips',
    themeCode: 'Q1',
    themeNumber: 1,
    theme: 'Sejarah Nusantara',
    showOn: '',
    createdAt: 1700000004000,
    units: [
      {
        unitId: 170000000401,
        unitTitle: 'Kerajaan Maritim',
        questions: [
          {
            id: 1700000004001,
            text: 'Kerajaan maritim terbesar di Nusantara yang berpusat di Sumatera adalah...',
            options: ['Majapahit', 'Sriwijaya', 'Mataram', 'Tarumanegara'],
            correctAnswer: 1,
            explanation: 'Kerajaan Sriwijaya dikenal sebagai kerajaan maritim besar di Sumatera.'
          }
        ]
      }
    ]
  },
  {
    id: 'bing-tenses-dasar',
    mapel: 'inggris',
    mapelId: 'bing',
    themeCode: 'Q1',
    themeNumber: 1,
    theme: 'Basic Tenses',
    showOn: '',
    createdAt: 1700000005000,
    units: [
      {
        unitId: 170000000501,
        unitTitle: 'Simple Present Tense',
        questions: [
          {
            id: 1700000005001,
            text: 'She ____ to school every morning.',
            options: ['go', 'goes', 'going', 'gone'],
            correctAnswer: 1,
            explanation: 'Untuk subjek orang ketiga tunggal (she), kata kerja ditambah -es menjadi goes.'
          }
        ]
      }
    ]
  },
  {
    id: 'indo-puebi-dasar',
    mapel: 'indonesia',
    mapelId: 'indonesia',
    themeCode: 'Q1',
    themeNumber: 1,
    theme: 'Ejaan & Kalimat Efektif',
    showOn: '',
    createdAt: 1700000006000,
    units: [
      {
        unitId: 170000000601,
        unitTitle: 'Kata Baku',
        questions: [
          {
            id: 1700000006001,
            text: 'Manakah penulisan kata baku yang benar?',
            options: ['Aktifitas', 'Aktivitas', 'Aktipitas', 'Aktivitet'],
            correctAnswer: 1,
            explanation: 'Menurut KBBI, bentuk baku yang benar adalah "aktivitas".'
          }
        ]
      }
    ]
  }
];

let dummyDailyPaths = [...initialDailyPaths];

export const getDummyDailyPaths = () =>
  [...dummyDailyPaths].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

export const getDummyDailyPathById = (id) =>
  dummyDailyPaths.find((item) => item.id === id) || null;

export const addDummyDailyPath = (data) => {
  const numericCode = parseInt(String(data.themeCode || data.themeNumber || '').replace(/^\D+/g, ''), 10) || 1;
  const newItem = {
    id: data.id || `dummy-quiz-${now()}`,
    mapel: data.mapel || data.mapelId || 'mtk',
    mapelId: data.mapelId || (data.mapel === 'inggris' ? 'bing' : data.mapel || 'mtk'),
    themeCode: data.themeCode || `Q${numericCode}`,
    themeNumber: data.themeNumber ?? numericCode,
    theme: data.theme || 'Tema Baru',
    showOn: data.showOn || '',
    units: Array.isArray(data.units) ? data.units : [],
    createdAt: now()
  };
  dummyDailyPaths = [...dummyDailyPaths, newItem];
  return newItem;
};

export const saveDummyDailyPath = (themeData) => {
  const existingIdx = dummyDailyPaths.findIndex((item) => item.id === themeData.id);
  const record = {
    ...themeData,
    mapel: themeData.mapel || themeData.mapelId || 'mtk',
    mapelId: themeData.mapelId || themeData.mapel || 'mtk',
    createdAt: themeData.createdAt || now()
  };
  if (existingIdx >= 0) {
    dummyDailyPaths[existingIdx] = record;
  } else {
    dummyDailyPaths = [...dummyDailyPaths, record];
  }
  return record;
};

export const updateDummyDailyPath = (id, updates) => {
  let updated = null;
  dummyDailyPaths = dummyDailyPaths.map((item) => {
    if (item.id === id) {
      updated = { ...item, ...updates };
      return updated;
    }
    return item;
  });
  return updated;
};

export const deleteDummyDailyPath = (id) => {
  dummyDailyPaths = dummyDailyPaths.filter((item) => item.id !== id);
};

// =========================================================================
// 2. DUMMY `chapters` (Bab Materi Belajar, Latihan, & Mini Ulangan)
// =========================================================================
const initialChapters = [
  {
    id: 'ch-mtk-1',
    subjectId: 'mtk',
    order: 1,
    title: 'Aljabar Linear Dasar',
    pdfUrl: '',
    createdAt: 1700000010000,
    latihanSoal: [
      {
        id: 1,
        question: 'Jika x + 7 = 15, berapakah nilai x?',
        options: ['6', '7', '8', '9'],
        answer: '8',
        explanation: 'x = 15 - 7 = 8.'
      },
      {
        id: 2,
        question: 'Sederhanakan bentuk 5a + 3a - 2a.',
        options: ['4a', '6a', '8a', '10a'],
        answer: '6a',
        explanation: '(5 + 3 - 2)a = 6a.'
      }
    ],
    miniUlangan: [
      {
        id: 1,
        question: 'Nilai x dari 4x = 28 adalah...',
        options: ['5', '6', '7', '8'],
        answer: '7',
        explanation: 'x = 28 / 4 = 7.'
      },
      {
        id: 2,
        question: 'Jika 2x - 6 = 4, maka x bernilai...',
        options: ['3', '4', '5', '6'],
        answer: '5',
        explanation: '2x = 10 sehingga x = 5.'
      }
    ]
  },
  {
    id: 'ch-mtk-2',
    subjectId: 'mtk',
    order: 2,
    title: 'Peluang dan Kombinatorika',
    pdfUrl: '',
    createdAt: 1700000011000,
    latihanSoal: [
      {
        id: 1,
        question: 'Peluang munculnya angka genap pada pelemparan 1 dadu adalah...',
        options: ['1/6', '1/3', '1/2', '2/3'],
        answer: '1/2',
        explanation: 'Angka genap = {2, 4, 6}, jadi 3/6 = 1/2.'
      }
    ],
    miniUlangan: [
      {
        id: 1,
        question: 'Berapa banyak hasil yang mungkin saat melempar 2 koin bersamaan?',
        options: ['2', '3', '4', '6'],
        answer: '4',
        explanation: 'AA, AG, GA, GG = 4 kemungkinan.'
      }
    ]
  },
  {
    id: 'ch-ipa-1',
    subjectId: 'ipa',
    order: 1,
    title: 'Besaran, Satuan, dan Gerak',
    pdfUrl: '',
    createdAt: 1700000012000,
    latihanSoal: [
      {
        id: 1,
        question: 'Alat untuk mengukur panjang dengan ketelitian 0,01 mm adalah...',
        options: ['Penggaris', 'Jangka sorong', 'Mikrometer sekrup', 'Meteran'],
        answer: 'Mikrometer sekrup',
        explanation: 'Mikrometer sekrup memiliki ketelitian 0,01 mm.'
      }
    ],
    miniUlangan: [
      {
        id: 1,
        question: 'Kecepatan benda yang menempuh 100 m dalam 20 detik adalah...',
        options: ['2 m/s', '4 m/s', '5 m/s', '10 m/s'],
        answer: '5 m/s',
        explanation: 'v = s / t = 100 / 20 = 5 m/s.'
      }
    ]
  },
  {
    id: 'ch-ips-1',
    subjectId: 'ips',
    order: 1,
    title: 'Interaksi Sosial & Lembaga',
    pdfUrl: '',
    createdAt: 1700000013000,
    latihanSoal: [
      {
        id: 1,
        question: 'Syarat terjadinya interaksi sosial adalah kontak sosial dan...',
        options: ['Konflik', 'Komunikasi', 'Kompetisi', 'Mobilitas'],
        answer: 'Komunikasi',
        explanation: 'Dua syarat utama interaksi sosial adalah kontak sosial dan komunikasi.'
      }
    ],
    miniUlangan: [
      {
        id: 1,
        question: 'Kerja sama untuk mencapai tujuan bersama disebut...',
        options: ['Asosiatif', 'Disosiatif', 'Kontravensi', 'Ajudikasi'],
        answer: 'Asosiatif',
        explanation: 'Kerja sama termasuk proses sosial asosiatif.'
      }
    ]
  },
  {
    id: 'ch-bing-1',
    subjectId: 'inggris',
    order: 1,
    title: 'Reading & Simple Present',
    pdfUrl: '',
    createdAt: 1700000014000,
    latihanSoal: [
      {
        id: 1,
        question: 'They ____ football every weekend.',
        options: ['plays', 'play', 'played', 'playing'],
        answer: 'play',
        explanation: 'Subjek jamak (they) menggunakan verb 1 tanpa -s.'
      }
    ],
    miniUlangan: [
      {
        id: 1,
        question: 'Choose the correct antonym for "ancient".',
        options: ['Old', 'Modern', 'Historic', 'Past'],
        answer: 'Modern',
        explanation: 'Lawan kata "ancient" (kuno) adalah "modern".'
      }
    ]
  },
  {
    id: 'ch-indo-1',
    subjectId: 'indonesia',
    order: 1,
    title: 'Struktur Teks & PUEBI',
    pdfUrl: '',
    createdAt: 1700000015000,
    latihanSoal: [
      {
        id: 1,
        question: 'Gagasan utama dalam sebuah paragraf disebut juga...',
        options: ['Ide pokok', 'Kalimat penjelas', 'Konjungsi', 'Simpulan'],
        answer: 'Ide pokok',
        explanation: 'Ide pokok merupakan inti bahasan dari sebuah paragraf.'
      }
    ],
    miniUlangan: [
      {
        id: 1,
        question: 'Penggunaan huruf kapital yang tepat terdapat pada...',
        options: ['Saya tinggal di bandung.', 'Saya tinggal di Bandung.', 'saya tinggal di Bandung.', 'Saya Tinggal Di Bandung.'],
        answer: 'Saya tinggal di Bandung.',
        explanation: 'Huruf kapital dipakai di awal kalimat dan nama geografis.'
      }
    ]
  }
];

let dummyChapters = [...initialChapters];

export const getDummyChapters = (subjectId) =>
  dummyChapters
    .filter((ch) => !subjectId || ch.subjectId === subjectId)
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

export const getDummyChapterById = (chapterId) =>
  dummyChapters.find((ch) => ch.id === chapterId) || null;

export const addDummyChapter = (data) => {
  const newChapter = {
    id: `ch-${data.subjectId}-${now()}`,
    subjectId: data.subjectId,
    title: data.title,
    order: Number(data.order || 1),
    pdfUrl: data.pdfUrl || '',
    latihanSoal: data.latihanSoal || null,
    miniUlangan: data.miniUlangan || null,
    createdAt: now()
  };
  dummyChapters = [...dummyChapters, newChapter];
  return newChapter;
};

export const updateDummyChapter = (chapterId, updates) => {
  let updated = null;
  dummyChapters = dummyChapters.map((ch) => {
    if (ch.id === chapterId) {
      updated = { ...ch, ...updates };
      return updated;
    }
    return ch;
  });
  return updated;
};

export const getDummyChapterCounts = () => {
  const counts = { mtk: 0, ipa: 0, ips: 0, inggris: 0, indonesia: 0 };
  dummyChapters.forEach((ch) => {
    if (ch.subjectId && counts[ch.subjectId] !== undefined) {
      counts[ch.subjectId] += 1;
    }
  });
  return counts;
};

// =========================================================================
// 3. DUMMY `userProgress`
// =========================================================================
const dummyUserProgress = {};

export const getDummyUserProgress = (userId) => {
  if (!userId) return { completedUnits: [] };
  if (!dummyUserProgress[userId]) {
    dummyUserProgress[userId] = { completedUnits: [] };
  }
  return { ...dummyUserProgress[userId] };
};

export const saveDummyUnitCompletion = (userId, pathId, unitId) => {
  if (!userId || !pathId || !unitId) return;
  const current = dummyUserProgress[userId] || { completedUnits: [] };
  const unitIdentifier = `${pathId}_${unitId}`;
  const exists = (current.completedUnits || []).some((u) => u.unitIdentifier === unitIdentifier);
  if (!exists) {
    current.completedUnits = [
      ...(current.completedUnits || []),
      { unitIdentifier, completedAt: now() }
    ];
  }
  dummyUserProgress[userId] = current;
};

export const updateDummySubjectProgress = (userId, subjectId, order) => {
  if (!userId || !subjectId) return;
  const current = dummyUserProgress[userId] || { completedUnits: [] };
  current[subjectId] = Number(order || 0);
  dummyUserProgress[userId] = current;
};

// =========================================================================
// 4. DUMMY `global_chats`
// =========================================================================
let dummyGlobalChats = [
  {
    id: 'gc-1',
    uid: 'dummy-user-1',
    username: 'nabila1024',
    name: 'Nabila Putri',
    text: 'Halo semua! Ada yang sedang latihan aljabar hari ini?',
    createdAt: 1700000020000
  },
  {
    id: 'gc-2',
    uid: 'dummy-user-2',
    username: 'rafli2048',
    name: 'Rafli Pratama',
    text: 'Halo! Ini ruang obrolan sementara menggunakan data dummy.',
    createdAt: 1700000025000
  }
];

export const getDummyGlobalChats = () => [...dummyGlobalChats];

export const addDummyGlobalChat = (msg) => {
  const newMsg = {
    id: `gc-${now()}`,
    ...msg,
    createdAt: now()
  };
  dummyGlobalChats = [...dummyGlobalChats, newMsg];
  return newMsg;
};

// =========================================================================
// 5. DUMMY `personal_chats/{roomId}/messages`
// =========================================================================
const dummyPersonalChats = {};

export const getDummyPersonalMessages = (roomId) => [
  ...(dummyPersonalChats[roomId] || [])
];

export const addDummyPersonalMessage = (roomId, msg) => {
  const newMsg = {
    id: `pc-${now()}`,
    ...msg,
    createdAt: now(),
    status: msg.status || 'sent'
  };
  dummyPersonalChats[roomId] = [...(dummyPersonalChats[roomId] || []), newMsg];
  return newMsg;
};

export const markDummyPersonalRead = (roomId, readerUid) => {
  const msgs = dummyPersonalChats[roomId];
  if (!msgs) return;
  dummyPersonalChats[roomId] = msgs.map((m) =>
    m.uid !== readerUid && m.status !== 'read' ? { ...m, status: 'read' } : m
  );
};
