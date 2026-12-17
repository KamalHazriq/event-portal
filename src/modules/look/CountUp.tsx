'use client';

import { useEffect, useRef } from 'react';

/**
 * A number that counts up from zero when it first scrolls into view. The
 * page is drawn with the real number, so without the script, for screen
 * readers and for people who ask for less motion, it is simply the number.
 */
export function CountUp({
  value,
  className,
  grouped = false,
}: {
  value: number;
  className?: string;
  /** Write thousands with commas: 9,820. */
  grouped?: boolean;
}) {
  const show = (n: number) => (grouped ? n.toLocaleString('en-GB') : String(n));
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || value <= 0) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!('IntersectionObserver' in window)) return;
    let frame = 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        const start = performance.now();
        const duration = 900;
        const tick = (t: number) => {
          const p = Math.min(1, (t - start) / duration);
          // Ease out, so it settles on the number rather than stopping dead.
          el.textContent = show(Math.round(value * (1 - (1 - p) ** 3)));
          if (p < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      el.textContent = show(value);
    };
    // show only changes with grouped, which never changes for one number.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <span ref={ref} className={className}>
      {show(value)}
    </span>
  );
}
