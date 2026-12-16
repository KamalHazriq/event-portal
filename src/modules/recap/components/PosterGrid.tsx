'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { Icon } from '@/components/icons';

export type RecapPoster = {
  id: string;
  title: string;
  /** The session, under a poster that has a name of its own (such as "Group A"). */
  subtitle?: string;
  src: string;
};

const ROUND =
  'grid size-11 shrink-0 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25';

/**
 * One day's summary posters as cards of one size: the top of the poster on a
 * navy and gold tile, the session title on a plate below. A tap opens the
 * whole poster on screen, to zoom in and save.
 */
export function PosterGrid({ posters }: { posters: RecapPoster[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-5">
        {posters.map((poster, i) => (
          <li key={poster.id} className="flex">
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
              {/* The full title. Plates in a row grow to the tallest one, so cards line up. */}
              <span className="relative z-10 -mt-4 flex min-h-[4.5rem] w-[92%] grow items-center justify-center rounded-xl border border-[#E2A93B]/60 bg-surface px-2 py-1.5 shadow-md">
                <span className="text-[0.8rem] font-bold leading-snug text-ink sm:text-sm">
                  {poster.title}
                  {poster.subtitle ? (
                    <span className="mt-0.5 block text-[0.7rem] font-normal text-ink-soft sm:text-xs">
                      {poster.subtitle}
                    </span>
                  ) : null}
                </span>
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

/** Saves the poster: the phone's share sheet (Save Image) where there is one, else a download. */
async function savePoster(poster: RecapPoster): Promise<void> {
  try {
    const blob = await (await fetch(poster.src)).blob();
    const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
    const name = `${
      poster.title
        .replace(/[^\w]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60) || 'poster'
    }.${ext}`;
    const file = new File([blob], name, { type: blob.type || 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      return;
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  } catch {
    // Closing the share sheet without choosing counts as an error: ignore it.
  }
}

/**
 * A poster over everything, the whole of it on screen. Tap it (or Zoom in)
 * to see it larger and drag around; tap again (or Fit) to see it whole.
 * Arrows (and ← →) go to the other posters of the day; the X, Escape or
 * the phone's back button closes it.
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
  const [zoomed, setZoomed] = useState(false);
  const many = posters.length > 1;
  const area = useRef<HTMLDivElement>(null);
  // Where to centre after zooming in: the tapped point, as a share of the poster.
  const focus = useRef({ x: 0.5, y: 0.2 });
  // Closing takes back the history step added on opening.
  const close = useCallback(() => window.history.back(), []);
  const go = useCallback(
    (step: number) => {
      setZoomed(false);
      setIndex((i) => (i + step + posters.length) % posters.length);
    },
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

  // After zooming in, bring the tapped point to the middle of the screen.
  useEffect(() => {
    const box = area.current;
    if (!box) return;
    if (!zoomed) {
      box.scrollTo({ top: 0, left: 0 });
      return;
    }
    box.scrollTo({
      left: focus.current.x * box.scrollWidth - box.clientWidth / 2,
      top: focus.current.y * box.scrollHeight - box.clientHeight / 2,
    });
  }, [zoomed, index]);

  const toggleZoom = (e?: React.MouseEvent<HTMLImageElement>) => {
    if (e && !zoomed) {
      const rect = e.currentTarget.getBoundingClientRect();
      focus.current = {
        x: (e.clientX - rect.left) / rect.width,
        y: (e.clientY - rect.top) / rect.height,
      };
    } else if (!zoomed) {
      focus.current = { x: 0.5, y: 0.2 };
    }
    setZoomed((z) => !z);
  };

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
          {poster.subtitle ? (
            <span className="block text-xs font-normal text-white/70">{poster.subtitle}</span>
          ) : null}
        </h2>
        <button type="button" onClick={close} aria-label="Close" autoFocus className={ROUND}>
          <Icon name="close" className="size-6" />
        </button>
      </div>
      <div
        ref={area}
        className={`min-h-0 grow overscroll-contain px-2 ${zoomed ? 'overflow-auto' : 'flex items-center justify-center overflow-hidden'}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- uploads are served as they are */}
        <img
          key={poster.src}
          src={poster.src}
          alt={`Summary poster: ${poster.title}`}
          onClick={toggleZoom}
          className={
            zoomed
              ? 'block h-auto w-[250%] max-w-none cursor-zoom-out rounded-lg lg:w-[160%]'
              : 'block max-h-full max-w-full cursor-zoom-in rounded-lg object-contain'
          }
        />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 text-white">
        {many ? (
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Previous poster"
            className={ROUND}
          >
            <Icon name="arrow" className="size-6 rotate-180" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => toggleZoom()}
          aria-pressed={zoomed}
          className="min-h-11 rounded-full bg-white/15 px-4 font-semibold hover:bg-white/25"
        >
          {zoomed ? 'Fit' : 'Zoom in'}
        </button>
        <button
          type="button"
          onClick={() => void savePoster(poster)}
          className="min-h-11 rounded-full bg-white px-5 font-semibold text-black hover:bg-white/90"
        >
          Save
        </button>
        {many ? (
          <button type="button" onClick={() => go(1)} aria-label="Next poster" className={ROUND}>
            <Icon name="arrow" className="size-6" />
          </button>
        ) : null}
        {many ? (
          <span className="sr-only" aria-live="polite">
            Poster {index + 1} of {posters.length}
          </span>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
