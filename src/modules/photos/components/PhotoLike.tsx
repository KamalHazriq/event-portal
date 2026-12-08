'use client';

import { Icon } from '@/components/icons';
import { useState } from 'react';
import { buttonClass } from '@/components/ui/classes';

/**
 * The heart under a photo: tap to like, tap again to take it back. The count
 * changes at once; the server is told in the background and its count wins.
 */
export function PhotoLike({
  photoId,
  likes,
  liked,
  overlay = false,
}: {
  photoId: string;
  likes: number;
  liked: boolean;
  /** Small and dark, to sit on the corner of a photo (Home). */
  overlay?: boolean;
}) {
  const [count, setCount] = useState(likes);
  const [on, setOn] = useState(liked);
  const [busy, setBusy] = useState(false);

  return (
    <form
      action="/api/photos/social"
      method="post"
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        const next = !on;
        setBusy(true);
        setOn(next);
        setCount((n) => Math.max(0, n + (next ? 1 : -1)));
        try {
          const body = new FormData(event.currentTarget);
          body.set('action', next ? 'like' : 'unlike');
          const res = await fetch('/api/photos/social', {
            method: 'POST',
            body,
            headers: { Accept: 'application/json' },
          });
          const json = (await res.json()) as { likes?: number };
          if (typeof json.likes === 'number') setCount(json.likes);
        } catch {
          // The tap still counted on this screen; the next refresh will say.
        } finally {
          setBusy(false);
        }
      }}
    >
      {/* Without JavaScript the form likes; taking a like back needs the script. */}
      <input type="hidden" name="action" value={on ? 'unlike' : 'like'} />
      <input type="hidden" name="photoId" value={photoId} />
      <button
        type="submit"
        aria-pressed={on}
        aria-label={`${on ? 'Liked' : 'Like'} this photo, ${count} so far`}
        className={
          overlay
            ? `pressable inline-flex min-h-9 items-center gap-1.5 rounded-full bg-black/60 px-3 text-sm font-semibold text-white backdrop-blur-sm ${on ? 'text-rose-300' : ''}`
            : buttonClass(
                'secondary',
                'sm',
                `gap-1.5 rounded-full ${on ? 'border-primary text-primary' : ''}`,
              )
        }
      >
        <Icon name="heart" filled={on} className="size-4" />
        <span className="tabular-nums">{count}</span>
      </button>
    </form>
  );
}
