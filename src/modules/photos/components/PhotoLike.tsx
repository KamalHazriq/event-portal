'use client';

import { Icon } from '@/components/icons';
import { useState } from 'react';

/**
 * Taps made since this page was opened. Going back to a page can show a copy
 * kept from a moment ago, so the heart uses the latest tap instead of that copy.
 */
const tapped = new Map<string, { on: boolean; count: number; at: number }>();
/** A cached page is never older than this, so a tap older than it is no longer needed. */
const REMEMBER_MS = 60_000;

function latest(photoId: string, liked: boolean, likes: number) {
  const tap = tapped.get(photoId);
  if (tap && Date.now() - tap.at < REMEMBER_MS) return { on: tap.on, count: tap.count };
  return { on: liked, count: likes };
}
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
  plain = false,
}: {
  photoId: string;
  likes: number;
  liked: boolean;
  /** Small and dark, to sit on the corner of a photo (Home). */
  overlay?: boolean;
  /** No border, like Instagram's row under a photo (the photo wall cards). */
  plain?: boolean;
}) {
  const [count, setCount] = useState(() => latest(photoId, liked, likes).count);
  const [on, setOn] = useState(() => latest(photoId, liked, likes).on);
  const [busy, setBusy] = useState(false);
  // When the page refreshes with new numbers, show them.
  const [seen, setSeen] = useState({ liked, likes });
  if (seen.liked !== liked || seen.likes !== likes) {
    setSeen({ liked, likes });
    const now = latest(photoId, liked, likes);
    setOn(now.on);
    setCount(now.count);
  }

  return (
    <form
      action="/api/photos/social"
      method="post"
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        const next = !on;
        const before = { on, count };
        const guess = Math.max(0, count + (next ? 1 : -1));
        setBusy(true);
        setOn(next);
        setCount(guess);
        try {
          const body = new FormData(event.currentTarget);
          body.set('action', next ? 'like' : 'unlike');
          const res = await fetch('/api/photos/social', {
            method: 'POST',
            body,
            headers: { Accept: 'application/json' },
          });
          const json = (await res.json().catch(() => ({}))) as { ok?: boolean; likes?: number };
          if (!res.ok || !json.ok) throw new Error('not saved');
          const final = typeof json.likes === 'number' ? json.likes : guess;
          setCount(final);
          tapped.set(photoId, { on: next, count: final, at: Date.now() });
        } catch {
          // Not saved: put the heart back as it was, so it never shows a like that is not there.
          setOn(before.on);
          setCount(before.count);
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
          plain
            ? `pressable inline-flex min-h-11 items-center gap-1 rounded-full px-1.5 text-sm font-semibold hover:bg-canvas ${on ? 'text-primary' : 'text-ink'}`
            : overlay
              ? `pressable inline-flex min-h-9 items-center gap-1.5 rounded-full bg-black/60 px-3 text-sm font-semibold text-white ${on ? 'text-rose-300' : ''}`
              : buttonClass(
                  'secondary',
                  'sm',
                  `gap-1.5 rounded-full ${on ? 'border-primary text-primary' : ''}`,
                )
        }
      >
        <Icon name="heart" filled={on} className={plain ? 'size-5' : 'size-4'} />
        <span className="tabular-nums">{count}</span>
      </button>
    </form>
  );
}
