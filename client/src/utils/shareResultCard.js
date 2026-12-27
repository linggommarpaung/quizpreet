// client/src/utils/shareResultCard.js
// Generator gambar PNG hasil Quiz / Latihan Materi (1080x1350) berbasis HTML5 Canvas
// dilengkapi kutipan inspiratif tokoh/ilmuwan serta penyusun caption otomatis WhatsApp (qp.tun.asia).

export const SHARE_SITE_HOST = 'qp.tun.asia';
export const SHARE_SITE_URL = 'https://qp.tun.asia';

export const EXPERT_QUOTES = [
  {
    text: 'Keberhasilan bukanlah milik orang yang pintar, tetapi milik mereka yang senantiasa berusaha.',
    author: 'B.J. Habibie',
  },
  {
    text: 'Jika aku dapat melihat lebih jauh, itu karena aku berdiri di atas bahu para raksasa.',
    author: 'Isaac Newton',
  },
  {
    text: 'Pendidikan bukan sekadar mempelajari fakta, melainkan melatih pikiran untuk berpikir.',
    author: 'Albert Einstein',
  },
  {
    text: 'Ing ngarsa sung tuladha, ing madya mangun karsa, tut wuri handayani.',
    author: 'Ki Hajar Dewantara',
  },
  {
    text: 'Tidak ada sesuatu yang perlu ditakuti dalam hidup, yang ada hanyalah hal yang perlu dipahami.',
    author: 'Marie Curie',
  },
  {
    text: 'Rasa ingin tahu adalah langkah pertama menuju penemuan besar.',
    author: 'Galileo Galilei',
  },
  {
    text: 'Belajar tidak pernah melelahkan pikiran.',
    author: 'Leonardo da Vinci',
  },
  {
    text: 'Selama masih ada rasa ingin tahu, seseorang tidak akan pernah berhenti bertumbuh.',
    author: 'Richard Feynman',
  },
  {
    text: 'Habis gelap terbitlah terang.',
    author: 'R.A. Kartini',
  },
  {
    text: 'Betapa pun sulitnya hidup, selalu ada sesuatu yang bisa kamu lakukan dan kuasai.',
    author: 'Stephen Hawking',
  },
  {
    text: 'Masa depan adalah milik mereka yang mau menyiapkan diri hari ini.',
    author: 'Nikola Tesla',
  },
  {
    text: 'Tidak ada hal yang terlalu menakjubkan untuk menjadi nyata jika sesuai hukum alam.',
    author: 'Michael Faraday',
  },
];

export const pickRandomQuote = () =>
  EXPERT_QUOTES[Math.floor(Math.random() * EXPERT_QUOTES.length)];

const drawRoundedRect = (ctx, x, y, width, height, radius) => {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
};

const wrapLines = (ctx, text, maxWidth, maxLines = 2) => {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['QuizPride'];
  const lines = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const test = current ? `${current} ${words[i]}` : words[i];
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        let trimmed = rest;
        while (ctx.measureText(trimmed).width > maxWidth && trimmed.length > 3) {
          trimmed = `${trimmed.slice(0, -2)}…`;
        }
        lines.push(trimmed);
        return lines;
      }
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
};

export const buildShareCaption = ({
  type = 'quiz',
  title = '',
  percent = 0,
  correct = 0,
  total = 0,
}) => {
  const safeTitle = String(title || (type === 'quiz' ? 'QuizPride' : 'Materi Belajar')).trim();
  const safePct = Math.round(Number(percent) || 0);
  const safeCorrect = Number(correct) || 0;
  const safeTotal = Number(total) || 0;

  if (type === 'materi') {
    return `Aku baru saja selesai memahami materi "${safeTitle}" di QuizPride dengan akurasi ${safePct}% (${safeCorrect}/${safeTotal} benar)! Yuk belajar bareng & tingkatkan skormu di ${SHARE_SITE_URL}`;
  }

  if (safePct >= 80) {
    return `Aku baru saja memenangkan quiz "${safeTitle}" di QuizPride dengan skor ${safePct}% (${safeCorrect}/${safeTotal} benar)! Berani kalahkan skorku? Mainkan sekarang di ${SHARE_SITE_URL}`;
  }

  return `Aku baru saja menyelesaikan quiz "${safeTitle}" di QuizPride dengan skor ${safePct}% (${safeCorrect}/${safeTotal} benar)! Ayo uji kemampuanmu juga di ${SHARE_SITE_URL}`;
};

export const buildWhatsAppShareUrl = (caption) =>
  `https://wa.me/?text=${encodeURIComponent(caption)}`;

const buildFilename = (type, title) => {
  const slug = String(title || 'hasil')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `quizpride-${type}-${slug || 'hasil'}.png`;
};

export const generateResultCardBlob = async ({
  type = 'quiz',
  title = 'QuizPride',
  subtitle = '',
  percent = 0,
  correct = 0,
  wrong = 0,
  extraLabel = 'Kosong',
  extraValue = 0,
  username = 'pelajar',
  headline = 'Kerja Bagus!',
  quote = null,
}) => {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia di browser ini.');

  const activeQuote = quote?.text ? quote : pickRandomQuote();
  const safePct = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
  const accentColor =
    safePct >= 80 ? '#22c55e' : safePct >= 60 ? '#38bdf8' : '#f59e0b';
  const accentSoft =
    safePct >= 80
      ? 'rgba(34, 197, 94, 0.24)'
      : safePct >= 60
        ? 'rgba(56, 189, 248, 0.24)'
        : 'rgba(245, 158, 11, 0.24)';

  // Latar belakang gradien mendalam
  const bg = ctx.createLinearGradient(0, 0, width, height);
  if (type === 'materi') {
    bg.addColorStop(0, '#0b1d3a');
    bg.addColorStop(0.5, '#0f2d5e');
    bg.addColorStop(1, '#091529');
  } else {
    bg.addColorStop(0, '#0d1b3d');
    bg.addColorStop(0.52, '#14387a');
    bg.addColorStop(1, '#091326');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Glow radial lembut di belakang lingkaran skor
  const halo = ctx.createRadialGradient(width / 2, 520, 30, width / 2, 520, 420);
  halo.addColorStop(0, accentSoft);
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);

  // Dekorasi titik sprinkle halus
  const sprinkleSpots = [
    [130, 165, 10, '#facc15'],
    [945, 150, 12, '#38bdf8'],
    [185, 395, 8, '#ec4899'],
    [895, 375, 9, '#22c55e'],
    [115, 760, 11, '#a855f7'],
    [965, 735, 10, '#fb7185'],
    [235, 240, 6, '#38bdf8'],
    [840, 250, 7, '#facc15'],
    [155, 550, 6, '#22c55e'],
    [930, 555, 7, '#f59e0b'],
  ];
  sprinkleSpots.forEach(([cx, cy, r, color]) => {
    ctx.save();
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Kartu kaca utama
  drawRoundedRect(ctx, 72, 68, width - 144, height - 136, 48);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.stroke();

  // Brand pill atas
  drawRoundedRect(ctx, width / 2 - 168, 114, 336, 56, 28);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fill();
  ctx.font = '700 27px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('QuizPride', width / 2, 142);

  // Label mode
  ctx.font = '800 22px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillStyle = '#93c5fd';
  ctx.fillText(
    type === 'materi' ? 'LATIHAN MATERI SELESAI' : 'HASIL QUIZ',
    width / 2,
    214
  );

  // Judul Quiz / Materi (maks 2 baris)
  ctx.font = '800 44px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillStyle = '#ffffff';
  const titleLines = wrapLines(ctx, title, width - 260, 2);
  titleLines.forEach((line, i) => {
    ctx.fillText(line, width / 2, 270 + i * 50);
  });

  if (subtitle) {
    ctx.font = '600 24px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    const subY = titleLines.length > 1 ? 368 : 324;
    const subLine = wrapLines(ctx, subtitle, width - 260, 1)[0];
    ctx.fillText(subLine, width / 2, subY);
  }

  // Lingkaran Skor Utama
  const ringX = width / 2;
  const ringY = 542;
  const ringR = 128;

  ctx.beginPath();
  ctx.arc(ringX, ringY, ringR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.fill();

  ctx.lineWidth = 22;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.arc(ringX, ringY, ringR, 0, Math.PI * 2);
  ctx.stroke();

  if (safePct > 0) {
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.strokeStyle = accentColor;
    ctx.beginPath();
    ctx.arc(
      ringX,
      ringY,
      ringR,
      -Math.PI / 2,
      -Math.PI / 2 + (Math.PI * 2 * safePct) / 100
    );
    ctx.stroke();
  }

  ctx.font = '800 74px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${safePct}%`, ringX, ringY - 8);
  ctx.font = '700 23px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.fillText(type === 'materi' ? 'Akurasi' : 'Skor Akhir', ringX, ringY + 46);

  // Headline pencapaian
  ctx.font = '800 36px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillStyle = '#ffffff';
  const headlineLine = wrapLines(ctx, headline, width - 250, 1)[0];
  ctx.fillText(headlineLine, width / 2, 730);

  // Grid 3 kartu statistik
  const stats = [
    { label: 'BENAR', value: String(correct), color: '#4ade80' },
    { label: 'SALAH', value: String(wrong), color: '#fb7185' },
    { label: String(extraLabel || 'INFO').toUpperCase(), value: String(extraValue), color: '#60a5fa' },
  ];
  const cardW = 264;
  const cardH = 128;
  const gap = 24;
  const startX = (width - (cardW * 3 + gap * 2)) / 2;
  const statY = 782;

  stats.forEach((stat, idx) => {
    const x = startX + idx * (cardW + gap);
    drawRoundedRect(ctx, x, statY, cardW, cardH, 26);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.stroke();

    ctx.font = '800 48px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillStyle = stat.color;
    ctx.fillText(stat.value, x + cardW / 2, statY + 52);

    ctx.font = '700 20px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.8)';
    ctx.fillText(stat.label, x + cardW / 2, statY + 98);
  });

  // Kutipan Inspiratif Tokoh / Ilmuwan
  const quoteBoxX = 114;
  const quoteBoxW = width - 228;
  const quoteBoxY = 940;
  const quoteBoxH = 166;
  drawRoundedRect(ctx, quoteBoxX, quoteBoxY, quoteBoxW, quoteBoxH, 26);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(147, 197, 253, 0.28)';
  ctx.stroke();

  ctx.font = 'italic 600 25px Georgia, "Times New Roman", serif';
  ctx.fillStyle = 'rgba(241, 245, 249, 0.94)';
  const quoteLines = wrapLines(ctx, `“${activeQuote.text}”`, quoteBoxW - 64, 3);
  const lineH = 34;
  const blockH = quoteLines.length * lineH;
  const firstLineY = quoteBoxY + (quoteBoxH - 36 - blockH) / 2 + lineH / 2 + 6;
  quoteLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, firstLineY + idx * lineH);
  });

  ctx.font = '700 21px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillStyle = '#93c5fd';
  ctx.fillText(`— ${activeQuote.author}`, width / 2, quoteBoxY + quoteBoxH - 28);

  // Footer username & domain
  ctx.font = '600 25px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.fillText(`@${String(username || 'pelajar').slice(0, 15)}`, width / 2, 1148);

  drawRoundedRect(ctx, width / 2 - 200, 1180, 400, 58, 29);
  ctx.fillStyle = '#1d90f5';
  ctx.fill();
  ctx.font = '800 27px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(SHARE_SITE_HOST, width / 2, 1209);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png', 1));
  if (!blob) throw new Error('Gagal membuat gambar hasil.');
  return { blob, filename: buildFilename(type, title) };
};

export const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};
