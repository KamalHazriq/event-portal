'use client';

import { useEffect, useState } from 'react';

/** Counts up from 0 to the value once, on reveal. Shows the number at once otherwise. */
export function CountUp({
  value,
  run,
  format = String,
}: {
  value: number;
  run: boolean;
  format?: (n: number) => string;
}) {
  const [n, setN] = useState(run ? 0 : value);
  useEffect(() => {
    if (!run) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const t = window.setTimeout(() => setN(value), 0);
      return () => window.clearTimeout(t);
    }
    const start = performance.now();
    const ms = 1400;
    let frame = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      setN(Math.round(value * (1 - Math.pow(1 - k, 3))));
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, run]);
  return <>{format(run ? n : value)}</>;
}
