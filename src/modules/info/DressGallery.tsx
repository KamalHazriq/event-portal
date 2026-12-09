'use client';

import { useState } from 'react';

import { PhotoLightbox } from './PhotoLightbox';

/** `short` is the caption under the picture; `look` is the full wording. */
type Look = { id: string; label: string; look: string; short: string };
type Who = 'men' | 'women';

const src = (id: string, who: Who) =>
  `/branding/dress/${id}${who === 'women' ? '-women' : ''}.webp`;

/**
 * The dress code, one picture a day, for men and for women when both are
 * there. Tap a picture to see it full screen.
 */
export function DressGallery({ looks, women }: { looks: Look[]; women: boolean }) {
  const [who, setWho] = useState<Who>('men');
  const [open, setOpen] = useState<number | null>(null);
  const shown: Who = women ? who : 'men';

  return (
    <>
      {women ? (
        <div
          role="group"
          aria-label="Show the dress code for"
          className="mb-3 inline-flex rounded-full border border-line bg-surface p-1"
        >
          {(['men', 'women'] as const).map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={shown === w}
              onClick={() => setWho(w)}
              className={`min-h-9 rounded-full px-4 text-sm font-semibold ${
                shown === w ? 'bg-primary text-on-primary' : 'text-ink-soft'
              }`}
            >
              {w === 'men' ? 'Men' : 'Women'}
            </button>
          ))}
        </div>
      ) : null}
      <ul className="grid grid-cols-3 gap-2 sm:gap-3 lg:max-w-3xl">
        {looks.map((d, i) => (
          <li key={d.id} className="overflow-hidden rounded-2xl border border-line bg-surface">
            <button
              type="button"
              onClick={() => setOpen(i)}
              aria-label={`${d.label}: ${d.look}. Show full screen`}
              className="block w-full"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src(d.id, shown)}
                alt=""
                loading="lazy"
                decoding="async"
                width={720}
                height={960}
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
      {open !== null ? (
        <PhotoLightbox
          photos={looks.map((d) => ({ src: src(d.id, shown), title: d.label, sub: d.look }))}
          start={open}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );
}
