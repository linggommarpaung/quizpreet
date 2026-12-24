// client/src/contexts/SoundContext.jsx
// State global untuk pengaturan efek suara klik (on/off & volume) + listener klik terpusat.

import React, { createContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { playClickSound } from '../utils/sound';

const STORAGE_ENABLED_KEY = 'qp_sound_enabled';
const STORAGE_VOLUME_KEY = 'qp_sound_volume';

const INTERACTIVE_SELECTOR =
  'button, a, [role="button"], [role="tab"], [role="switch"], input[type="checkbox"], input[type="radio"], select, [data-sound="click"]';

const isClickableTarget = (target) => {
  if (!(target instanceof Element)) return false;
  if (target.closest('[data-sound="none"]')) return false;

  const matched = target.closest(INTERACTIVE_SELECTOR);
  if (matched) {
    if (matched.disabled || matched.getAttribute('aria-disabled') === 'true') return false;
    return true;
  }

  // Tangkap kartu/baris div interaktif yang menggunakan cursor: pointer
  let node = target;
  let depth = 0;
  while (node && node !== document.body && node !== document.documentElement && depth < 4) {
    if (node.getAttribute('aria-disabled') === 'true') return false;
    if (window.getComputedStyle(node).cursor === 'pointer') return true;
    node = node.parentElement;
    depth += 1;
  }

  return false;
};

const SoundContext = createContext();

export const SoundProvider = ({ children }) => {
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_ENABLED_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [soundVolume, setSoundVolume] = useState(() => {
    try {
      const saved = parseFloat(localStorage.getItem(STORAGE_VOLUME_KEY));
      return Number.isFinite(saved) ? Math.max(0, Math.min(1, saved)) : 0.6;
    } catch {
      return 0.6;
    }
  });

  // Ref menjaga listener global tetap aktif tanpa perlu pasang-ulang setiap volume berubah
  const stateRef = useRef({ soundEnabled, soundVolume });
  stateRef.current = { soundEnabled, soundVolume };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ENABLED_KEY, String(soundEnabled));
    } catch {
      // Abaikan jika penyimpanan browser tidak tersedia
    }
  }, [soundEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_VOLUME_KEY, String(soundVolume));
    } catch {
      // Abaikan jika penyimpanan browser tidak tersedia
    }
  }, [soundVolume]);

  // Satu listener klik global (capture phase) untuk seluruh tombol & elemen interaktif
  useEffect(() => {
    const handleGlobalClick = (event) => {
      const { soundEnabled: enabled, soundVolume: volume } = stateRef.current;
      if (!enabled || volume <= 0) return;
      if (isClickableTarget(event.target)) {
        playClickSound(volume);
      }
    };

    document.addEventListener('click', handleGlobalClick, true);
    return () => document.removeEventListener('click', handleGlobalClick, true);
  }, []);

  const playClick = useCallback((overrideVolume) => {
    const vol = overrideVolume !== undefined ? overrideVolume : stateRef.current.soundVolume;
    playClickSound(vol);
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) {
        const previewVol = stateRef.current.soundVolume > 0 ? stateRef.current.soundVolume : 0.6;
        playClickSound(previewVol);
      }
      return next;
    });
  }, []);

  const contextValue = useMemo(
    () => ({
      soundEnabled,
      setSoundEnabled,
      toggleSound,
      soundVolume,
      setSoundVolume,
      playClick
    }),
    [soundEnabled, toggleSound, soundVolume, playClick]
  );

  return (
    <SoundContext.Provider value={contextValue}>
      {children}
    </SoundContext.Provider>
  );
};

export default SoundContext;
