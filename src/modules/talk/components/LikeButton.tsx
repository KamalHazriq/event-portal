'use client';

import { Icon } from '@/components/icons';
import { useState } from 'react';
import { buttonClass } from '@/components/ui/classes';

/**
 * The like on a comment. It counts at once and tells the server in the
 * background, so the page never reloads or jumps. Without JavaScript it is
 * still a plain form.
 */
export function LikeButton({
  sessionId,
  commentId,
  likes,
  liked,
  nowParam,
}: {
  sessionId: string;
  commentId: string;
  likes: number;
  liked: boolean;
  nowParam: string | null;
}) {
  const [count, setCount] = useState(likes);
  const [done, setDone] = useState(liked);

  return (
    <form
      action="/api/comments/like"
      method="post"
      onSubmit={async (event) => {
        event.preventDefault();
        if (done) return;
        setDone(true);
        setCount((n) => n + 1);
        try {
          const body = new FormData(event.currentTarget);
          const res = await fetch('/api/comments/like', {
            method: 'POST',
            body,
            headers: { Accept: 'application/json' },
          });
          const json = (await res.json()) as { likes?: number };
          if (typeof json.likes === 'number') setCount(json.likes);
        } catch {
          // The tap still counted on this screen; the next refresh will say.
        }
      }}
    >
      <input type="hidden" name="sessionId" value={sessionId} />
      <input type="hidden" name="commentId" value={commentId} />
      {nowParam ? <input type="hidden" name="now" value={nowParam} /> : null}
      <button
        type="submit"
        disabled={done}
        aria-label={`Like, ${count} so far`}
        className={buttonClass(
          'secondary',
          'sm',
          'gap-1.5 rounded-full disabled:border-primary disabled:text-primary',
        )}
      >
        <Icon name="thumb" className="size-4" />
        <span className="tabular-nums">{count}</span>
      </button>
    </form>
  );
}
