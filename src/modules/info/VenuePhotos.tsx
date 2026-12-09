'use client';

import { useRef, useState } from 'react';

import { Icon } from '@/components/icons';

import { PhotoLightbox } from './PhotoLightbox';

const ARROW =
  'absolute top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white backdrop-blur hover:bg-black/75';

/**
 * Photos of the venue, one at a time: swipe, or the arrows, for the next.
 * Tap a photo to see it full screen.
 */
export function VenuePhotos({ photos }: { photos: { src: string; caption: string }[] }) {
  const track = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState<number | null>(null);

  const goTo = (i: number) => {
    const el = track.current;
    if (!el) return;
    const next = (i + photos.length) % photos.length;
    el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' });
    setIndex(next);
  };
  const onScroll = () => {
    const el = track.current;
    if (el) setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  };

  return (
    <div className="relative mx-auto max-w-4xl">
      <ul
        ref={track}
        onScroll={onScroll}
        aria-label="Photos of the venue"
        className="flex snap-x snap-mandatory overflow-x-auto rounded-2xl border border-line [scrollbar-width:none]"
      >
        {photos.map((p, i) => (
          <li key={p.src} className="w-full shrink-0 snap-start">
            <button
              type="button"
              onClick={() => setOpen(i)}
              aria-label={`${p.caption}. Show full screen`}
              className="relative block w-full"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.src}
                alt=""
                loading={i === 0 ? 'eager' : 'lazy'}
                decoding="async"
                width={960}
                height={640}
                className="aspect-[3/2] w-full object-cover sm:aspect-[16/8]"
              />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-4 pb-3 pt-10 text-left font-semibold text-white">
                {p.caption}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {photos.length > 1 ? (
        <>
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            aria-label="Previous photo"
            className={`${ARROW} left-2`}
          >
            <Icon name="arrow" className="size-5 rotate-180" />
          </button>
          <button
            type="button"
            onClick={() => goTo(index + 1)}
            aria-label="Next photo"
            className={`${ARROW} right-2`}
          >
            <Icon name="arrow" className="size-5" />
          </button>
          <span className="absolute right-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-xs font-semibold tabular-nums text-white">
            {index + 1} / {photos.length}
          </span>
        </>
      ) : null}
      {open !== null ? (
        <PhotoLightbox
          photos={photos.map((p) => ({ src: p.src, title: p.caption }))}
          start={open}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </div>
  );
}

/** A picture inside a Venue Info tile, like the shuttle timetable. */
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
      {open ? <PhotoLightbox photos={[{ src, title }]} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
