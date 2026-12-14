'use client';

import { useEffect, useRef, useState } from 'react';

import { SLIDE_MS } from '../logic';
import { LikeBadge } from './LikeBadge';

type Slide = { id: string; caption: string; likes?: number; by?: string };

/**
 * The big screen slideshow: one approved photo at a time, cross fading. The
 * page refreshes every few seconds, so newly approved photos join the loop
 * without a reload, and the current photo is kept across refreshes.
 */
export function PhotoSlideshow({ slides }: { slides: Slide[] }) {
  const [index, setIndex] = useState(0);
  // The latest photos and place, read by the timer without restarting it on every refresh.
  const latest = useRef({ slides, index });
  useEffect(() => {
    latest.current = { slides, index };
  }, [slides, index]);

  useEffect(() => {
    if (slides.length < 2) return;
    // The next photo is loaded in the background first, and only then shown, so
    // the room never watches a photo load. If it cannot load, it is shown anyway.
    let cancelled = false;
    const timer = window.setInterval(() => {
      const { slides: all, index: at } = latest.current;
      const nextIndex = (at + 1) % all.length;
      const next = all[nextIndex];
      if (!next) return;
      const image = new Image();
      image.src = `/api/photos/${next.id}`;
      void image
        .decode()
        .catch(() => undefined)
        .then(() => {
          if (!cancelled) setIndex(nextIndex);
        });
    }, SLIDE_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [slides.length]);

  const current = slides[index % Math.max(1, slides.length)];
  if (!current) return null;

  return (
    <div className="relative flex h-full flex-col">
      <div className="relative min-h-0 flex-1">
        {/* Keyed by photo, so each new one fades in over the last. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={current.id}
          src={`/api/photos/${current.id}`}
          alt={current.caption || 'A photo from the event'}
          className="screen-fade absolute inset-0 h-full w-full rounded-[1vw] object-contain"
        />
        <LikeBadge count={current.likes} large />
      </div>
      <div className="mt-[2vh] flex items-baseline justify-between gap-[2vw]">
        <p className="min-w-0 truncate text-[clamp(1rem,2vw,2.8rem)] font-bold text-ink">
          {current.caption}
          {current.by ? (
            <span className="font-normal text-ink-soft">
              {current.caption ? ' · ' : ''}
              {current.by}
            </span>
          ) : null}
        </p>
        <p className="shrink-0 text-[clamp(0.9rem,1.4vw,2rem)] tabular-nums text-ink-soft">
          {(index % slides.length) + 1} / {slides.length}
        </p>
      </div>
    </div>
  );
}
