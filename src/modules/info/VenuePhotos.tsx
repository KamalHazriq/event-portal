'use client';

import { useState } from 'react';

import { PhotoLightbox, type LightboxPhoto } from './PhotoLightbox';

/**
 * Photos of the venue in a row that scrolls sideways, each with a caption.
 * Tap one to see it full screen.
 */
export function VenuePhotos({ photos }: { photos: { src: string; caption: string }[] }) {
  const [open, setOpen] = useState<LightboxPhoto | null>(null);
  return (
    <>
      <ul
        aria-label="Photos of the venue"
        className="-mx-6 flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 pb-2 lg:mx-0 lg:grid lg:grid-cols-5 lg:overflow-visible lg:px-0"
      >
        {photos.map((p) => (
          <li key={p.src} className="w-60 shrink-0 snap-start sm:w-72 lg:w-auto">
            <button
              type="button"
              onClick={() => setOpen({ src: p.src, title: p.caption })}
              aria-label={`${p.caption}. Show full screen`}
              className="group relative block w-full overflow-hidden rounded-2xl border border-line"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.src}
                alt=""
                loading="lazy"
                decoding="async"
                width={960}
                height={640}
                className="aspect-[3/2] w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pb-2 pt-8 text-left text-sm font-semibold text-white">
                {p.caption}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {open ? <PhotoLightbox photo={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

/** A picture inside a Venue info tile, like the shuttle timetable. */
export function TilePhoto({ src, title }: { src: string; title: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`${title}. Show full screen`}
        className="mt-3 block w-full overflow-hidden rounded-xl border border-line"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          className="h-32 w-full object-cover object-top"
        />
      </button>
      {open ? <PhotoLightbox photo={{ src, title }} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
