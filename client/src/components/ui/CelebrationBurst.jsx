// client/src/components/ui/CelebrationBurst.jsx
// Efek ledakan sprinkle/confetti satu kali saat kartu hasil kuis atau latihan pertama kali muncul.

import React, { useEffect, useState, useMemo } from 'react';
import styles from './CelebrationBurst.module.css';

const COLORS = [
  '#1d90f5',
  '#38bdf8',
  '#f59e0b',
  '#facc15',
  '#22c55e',
  '#ec4899',
  '#a855f7',
  '#fb7185',
  '#14b8a6',
];

const SHAPES = ['ribbon', 'dot', 'diamond'];

const buildParticles = (count = 54) =>
  Array.from({ length: count }, (_, idx) => {
    // Sebarkan merata 360 derajat dengan variasi jarak agar ledakan terlihat penuh & hidup
    const angle = (Math.PI * 2 * idx) / count + (Math.random() - 0.5) * 0.32;
    const distance = 90 + Math.random() * 210;
    const tx = Math.cos(angle) * distance;
    const ty = Math.sin(angle) * distance - (45 + Math.random() * 75);
    const rot = (Math.random() > 0.5 ? 1 : -1) * (240 + Math.random() * 480);
    const fall = 140 + Math.random() * 190;
    const size = 7 + Math.random() * 7;
    const delay = Math.random() * 0.14;
    const dur = 1.25 + Math.random() * 0.75;
    const color = COLORS[idx % COLORS.length];
    const shape = SHAPES[idx % SHAPES.length];

    return {
      id: idx,
      shape,
      style: {
        '--tx': `${tx.toFixed(1)}px`,
        '--ty': `${ty.toFixed(1)}px`,
        '--rot': `${rot.toFixed(0)}deg`,
        '--fall': `${fall.toFixed(0)}px`,
        '--size': `${size.toFixed(1)}px`,
        '--delay': `${delay.toFixed(2)}s`,
        '--dur': `${dur.toFixed(2)}s`,
        '--color': color,
      },
    };
  });

const CelebrationBurst = () => {
  const [visible, setVisible] = useState(true);

  const particles = useMemo(() => buildParticles(56), []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setVisible(false);
    }, 2400);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div className={styles.burstLayer} aria-hidden="true">
      {particles.map((p) => (
        <span
          key={p.id}
          className={`${styles.particle} ${styles[p.shape]}`}
          style={p.style}
        />
      ))}
    </div>
  );
};

export default CelebrationBurst;
