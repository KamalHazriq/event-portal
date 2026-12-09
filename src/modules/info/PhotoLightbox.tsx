'use client';

import { useEffect } from 'react';
import { createPortal } from 'react-dom';

import { Icon } from '@/components/icons';

export type LightboxPhoto = { src: string; title: string; sub?: string };

/**
 * One picture full screen, over everything. The X, Escape or a tap outside
 * closes it; the page behind does not scroll while it is open.
 */
export function PhotoLightbox({ photo, onClose }: { photo: LightboxPhoto; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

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
        className="absolute right-4 top-4 grid size-12 place-items-center rounded-full bg-white/15 text-white"
      >
        <Icon name="close" className="size-6" />
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photo.src}
        alt={label}
        className="max-h-[80dvh] w-auto max-w-full rounded-xl object-contain"
      />
      <p className="mt-3 text-center text-white">
        <span className={photo.sub ? 'block text-sm opacity-80' : 'block text-lg font-bold'}>
          {photo.title}
        </span>
        {photo.sub ? <span className="block text-lg font-bold">{photo.sub}</span> : null}
      </p>
    </div>,
    document.body,
  );
}
