'use client';

import Link from 'next/link';
import { useState } from 'react';

import { PhotoLike } from '@/modules/photos/components/PhotoLike';

const STEP = 4;

/**
 * The newest photos on Home: four at first, four more per "Show more", and
 * "Hide" back to four. Thumbnails only, loaded as they appear. A heart on
 * each photo likes it here, as on the photo wall.
 */
export function HomePhotos({
  photos,
}: {
  photos: { id: string; caption: string; likes: number; liked: boolean }[];
}) {
  const [shown, setShown] = useState(STEP);
  const visible = photos.slice(0, shown);
  return (
    <>
      <ul className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {visible.map((p) => (
          <li key={p.id} className="relative overflow-hidden rounded-2xl border border-line">
            <Link href="/photos" className="relative block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/photos/${p.id}?size=thumb`}
                loading="lazy"
                decoding="async"
                alt={p.caption || 'A photo from the photo wall'}
                className="aspect-[4/3] h-auto w-full object-cover"
              />
              {p.caption ? (
                // The caption over the photo, on a dark fade so it reads on any picture.
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2.5 pb-2 pt-6 text-xs font-semibold leading-snug text-white">
                  {p.caption}
                </span>
              ) : null}
            </Link>
            {/* Beside the link, not in it: one tap likes, it does not open the wall. */}
            <div className="absolute right-2 top-2">
              <PhotoLike photoId={p.id} likes={p.likes} liked={p.liked} overlay />
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        {shown < photos.length ? (
          <button
            type="button"
            onClick={() => setShown((n) => n + STEP)}
            className="pressable min-h-11 rounded-full border border-line px-5 text-sm font-semibold text-ink"
          >
            Show more
          </button>
        ) : null}
        {shown > STEP ? (
          <button
            type="button"
            onClick={() => setShown(STEP)}
            className="pressable min-h-11 rounded-full px-5 text-sm font-semibold text-ink-soft"
          >
            Hide
          </button>
        ) : null}
        {shown >= photos.length && photos.length > STEP ? (
          <Link href="/photos" className="text-sm font-semibold text-primary">
            See all photos
          </Link>
        ) : null}
      </div>
    </>
  );
}
