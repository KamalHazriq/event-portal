'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { Icon } from '@/components/icons';

/** `short` is the caption under the picture; `look` is the full wording. */
type Look = { id: string; label: string; look: string; short: string };

/**
 * The dress code, one picture a day. Tap a picture to see it full screen;
 * the X, Escape or a tap outside closes it.
 */
export function DressGallery({ looks }: { looks: Look[] }) {
  const [open, setOpen] = useState<Look | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  return (
    <>
      <ul className="grid grid-cols-3 gap-2 sm:gap-3 lg:max-w-3xl">
        {looks.map((d) => (
          <li key={d.id} className="overflow-hidden rounded-2xl border border-line bg-surface">
            <button
              type="button"
              onClick={() => setOpen(d)}
              aria-label={`${d.label}: ${d.look}. Show full screen`}
              className="block w-full"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/branding/dress/${d.id}.webp`}
                alt=""
                loading="lazy"
                decoding="async"
                className="aspect-[3/4] w-full object-cover object-top lg:aspect-[4/5]"
              />
            </button>
            <p className="p-2 text-center">
              <span className="block text-xs font-semibold text-ink-soft">{d.label}</span>
              <span className="block text-sm font-bold leading-tight text-ink">{d.short}</span>
            </p>
          </li>
        ))}
      </ul>
      {/* On the page body, so no moving parent can shift it. */}
      {open
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`${open.label}: ${open.look}`}
              className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black/90 p-4"
              onClick={(e) => e.target === e.currentTarget && setOpen(null)}
            >
              <button
                type="button"
                onClick={() => setOpen(null)}
                aria-label="Close"
                autoFocus
                className="absolute right-4 top-4 grid size-12 place-items-center rounded-full bg-white/15 text-white"
              >
                <Icon name="close" className="size-6" />
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/branding/dress/${open.id}.webp`}
                alt={`${open.label}: ${open.look}`}
                className="max-h-[80dvh] w-auto max-w-full rounded-xl object-contain"
              />
              <p className="mt-3 text-center text-white">
                <span className="block text-sm opacity-80">{open.label}</span>
                <span className="block text-lg font-bold">{open.look}</span>
              </p>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
