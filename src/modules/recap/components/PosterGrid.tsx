'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { Icon } from '@/components/icons';

export type RecapPoster = { id: string; title: string; time: string; src: string };

const ROUND =
  'grid size-11 shrink-0 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25';

/**
 * One day's summary posters as cards: the top of the poster on a navy and
 * gold tile, the session title on a plate below. A tap opens the poster at
 * full width, to scroll down and read; press and hold it to save.
 */
export function PosterGrid({ posters }: { posters: RecapPoster[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
        {posters.map((poster, i) => (
          <li key={poster.id}>
            <button
              type="button"
              onClick={() => setOpen(i)}
              className="pressable group flex w-full flex-col items-center rounded-xl text-center"
            >
              <span className="relative block aspect-[3/4] w-full overflow-hidden rounded-xl border border-[#E2A93B]/50 bg-[#0B1F4D] shadow-md">
                {/* eslint-disable-next-line @next/next/no-img-element -- uploads are served as they are */}
                <img
                  src={poster.src}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="size-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </span>
              <span className="relative z-10 -mt-4 flex min-h-[3.75rem] w-[92%] flex-col items-center justify-center rounded-xl border border-[#E2A93B]/60 bg-surface px-2 py-1.5 shadow-md">
                <span className="text-[0.8rem] font-bold leading-snug text-ink">
                  {poster.title}
                </span>
                <span className="mt-0.5 text-[0.7rem] text-ink-soft">{poster.time}</span>
              </span>
              <span className="sr-only">: open the poster</span>
            </button>
          </li>
        ))}
      </ul>
      {open !== null ? (
        <PosterViewer posters={posters} start={open} onClose={() => setOpen(null)} />
      ) : null}
    </>
  );
}

/**
 * A poster over everything, as wide as the screen allows, scrolling down so
 * the small print is readable. Arrows (and ← →) go to the other posters of
 * the day; the X or Escape closes it.
 */
function PosterViewer({
  posters,
  start,
  onClose,
}: {
  posters: RecapPoster[];
  start: number;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(start);
  const many = posters.length > 1;
  // Closing takes back the history step added on opening.
  const close = useCallback(() => window.history.back(), []);
  const go = useCallback(
    (step: number) => setIndex((i) => (i + step + posters.length) % posters.length),
    [posters.length],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [close, go]);

  // The phone's back button closes the poster instead of leaving the page.
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    window.history.pushState({ poster: true }, '');
    const onBack = () => closeRef.current();
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, []);

  // Each poster starts at its top.
  useEffect(() => {
    document.getElementById('poster-scroll')?.scrollTo({ top: 0 });
  }, [index]);

  const poster = posters[index] ?? posters[0]!;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="poster-title"
      className="fixed inset-0 z-[60] flex flex-col bg-black/95"
    >
      <div className="flex items-center gap-2 px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] text-white">
        <h2 id="poster-title" className="min-w-0 grow text-sm font-bold leading-snug">
          {poster.title}
        </h2>
        <button type="button" onClick={close} aria-label="Close" autoFocus className={ROUND}>
          <Icon name="close" className="size-6" />
        </button>
      </div>
      <div id="poster-scroll" className="min-h-0 grow overflow-y-auto overscroll-contain px-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- uploads are served as they are */}
        <img
          key={poster.src}
          src={poster.src}
          alt={`Summary poster: ${poster.title}`}
          className="mx-auto block h-auto w-full max-w-3xl rounded-lg"
        />
      </div>
      {many ? (
        <div className="flex items-center justify-center gap-4 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 text-white">
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Previous poster"
            className={ROUND}
          >
            <Icon name="arrow" className="size-6 rotate-180" />
          </button>
          <span className="min-w-14 text-center text-sm tabular-nums opacity-80" aria-live="polite">
            {index + 1} / {posters.length}
          </span>
          <button type="button" onClick={() => go(1)} aria-label="Next poster" className={ROUND}>
            <Icon name="arrow" className="size-6" />
          </button>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
