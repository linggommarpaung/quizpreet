// client/src/utils/sound.js
// Synthesizer Web Audio ringan untuk efek suara klik tanpa file audio eksternal.

let sharedAudioCtx = null;

const getAudioContext = () => {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
};

/**
 * Memutar efek suara klik renyah & jelas di speaker HP maupun desktop.
 * @param {number} volume Nilai volume antara 0 (senyap) hingga 1 (maksimal).
 */
export const playClickSound = (volume = 0.7) => {
  const safeVol = Math.max(0, Math.min(1, Number(volume) || 0));
  if (safeVol <= 0.001) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    // Layer 1: body "pop" lebih kuat agar terdengar jelas di speaker ponsel
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    const bodyPeak = safeVol * 0.55;

    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(720, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(220, now + 0.055);

    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.exponentialRampToValueAtTime(bodyPeak, now + 0.004);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(ctx.destination);

    // Layer 2: click transient tajam (triangle) supaya suara terasa hidup & renyah
    const snapOsc = ctx.createOscillator();
    const snapGain = ctx.createGain();
    const snapPeak = safeVol * 0.28;

    snapOsc.type = 'triangle';
    snapOsc.frequency.setValueAtTime(1450, now);
    snapOsc.frequency.exponentialRampToValueAtTime(520, now + 0.022);

    snapGain.gain.setValueAtTime(0.0001, now);
    snapGain.gain.exponentialRampToValueAtTime(snapPeak, now + 0.002);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

    snapOsc.connect(snapGain);
    snapGain.connect(ctx.destination);

    bodyOsc.start(now);
    bodyOsc.stop(now + 0.08);
    snapOsc.start(now);
    snapOsc.stop(now + 0.032);
  } catch {
    // Abaikan jika browser membatasi autoplay sebelum interaksi pengguna
  }
};

/**
 * Memutar efek suara notifikasi pesan masuk yang lembut & jelas (2 nada harmonis).
 * @param {number} volume Nilai volume antara 0 (senyap) hingga 1 (maksimal).
 */
export const playMessageNotificationSound = (volume = 0.7) => {
  const safeVol = Math.max(0, Math.min(1, Number(volume) || 0));
  if (safeVol <= 0.001) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const notes = [
      { freq: 880, start: 0, duration: 0.14, peak: safeVol * 0.28 }, // A5
      { freq: 1174.66, start: 0.11, duration: 0.24, peak: safeVol * 0.3 }, // D6
    ];

    notes.forEach(({ freq, start, duration, peak }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);

      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(peak, now + start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + duration + 0.02);
    });
  } catch {
    // Abaikan jika browser membatasi pemutaran audio otomatis
  }
};
