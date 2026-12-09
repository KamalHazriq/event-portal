'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { Icon } from '@/components/icons';

export type LightboxPhoto = { src: string; title: string; sub?: string };

const ROUND =
  'grid size-12 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25';

/**
 * Pictures full screen, over everything, starting at `start`. With more than
 * one: arrows (and the ← → keys) go to the previous and next. The X, Escape
 * or a tap outside closes it; the page behind does not scroll meanwhile.
 */
export function PhotoLightbox({
  photos,
  start = 0,
  onClose,
}: {
  photos: LightboxPhoto[];
  start?: number;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(start);
  const many = photos.length > 1;
  const go = useCallback(
    (step: number) => setIndex((i) => (i + step + photos.length) % photos.length),
    [photos.length],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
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
  }, [onClose, go]);

  const photo = photos[index] ?? photos[0]!;
  const label = photo.sub ? `${photo.title}: ${photo.sub}` : photo.title;
  // On the page body, so no moving parent can shift it.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black/90 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        autoFocus
        className={`absolute right-4 top-4 ${ROUND}`}
      >
        <Icon name="close" className="size-6" />
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={photo.src}
        src={photo.src}
        alt={label}
        className="max-h-[75dvh] w-auto max-w-full rounded-xl object-contain"
      />
      <p className="mt-3 text-center text-white" aria-live="polite">
        <span className={photo.sub ? 'block text-sm opacity-80' : 'block text-lg font-bold'}>
          {photo.title}
        </span>
        {photo.sub ? <span className="block text-lg font-bold">{photo.sub}</span> : null}
      </p>
      {many ? (
        <div className="mt-3 flex items-center gap-4 text-white">
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Previous photo"
            className={ROUND}
          >
            <Icon name="arrow" className="size-6 rotate-180" />
          </button>
          <span className="min-w-14 text-center text-sm tabular-nums opacity-80">
            {index + 1} / {photos.length}
          </span>
          <button type="button" onClick={() => go(1)} aria-label="Next photo" className={ROUND}>
            <Icon name="arrow" className="size-6" />
          </button>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
