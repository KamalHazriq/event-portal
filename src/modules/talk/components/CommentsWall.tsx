import Link from 'next/link';

import { CommentComposer } from './CommentComposer';
import { CommentStarters } from './CommentStarters';
import { LikeButton } from './LikeButton';

import type { Comment } from '@/data/types';

import { COMMENT_MESSAGES, MAX_COMMENT, publicComments } from '../logic';
import { localClock } from '@/modules/reports/logic';
import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';

/** How many comments show before "Show all". */
const FIRST_COMMENTS = 5;

/**
 * The comments on a talk: the buttons to take part on top, the comment box
 * under them once opened, then the comments, the first few and the rest
 * folded. Each post comes back to #comments with a short state code.
 */
export function CommentsWall({
  sessionId,
  comments,
  likedIds,
  state,
  nowParam,
  deviceId = null,
  signedInAs = null,
  timezone,
  needsApproval = false,
  askHref = null,
}: {
  sessionId: string;
  comments: Comment[];
  likedIds: string[];
  state: string | null;
  nowParam: string | null;
  /** This phone: its own comments show at once, marked as waiting. */
  deviceId?: string | null;
  /** The name comments are posted under. Null: not signed in yet. */
  signedInAs?: string | null;
  /** The event's time zone, for the time under each comment. */
  timezone?: string;
  /** Comments wait for the secretariat before they show. */
  needsApproval?: boolean;
  /** The talk's questions, when they are asked in the portal. */
  askHref?: string | null;
}) {
  const mine = deviceId
    ? comments.filter((c) => c.deviceId === deviceId && c.status === 'pending')
    : [];
  const shown = [...mine, ...publicComments(comments)];
  const liked = new Set(likedIds);
  const message = state ? COMMENT_MESSAGES[state] : undefined;
  const first = shown.slice(0, FIRST_COMMENTS);
  const rest = shown.slice(FIRST_COMMENTS);

  const item = (c: Comment) => (
    <li key={c.id} className="rounded-lg border border-line bg-background p-3">
      {c.status === 'pending' ? (
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-warning">
          Yours, waiting for approval
        </p>
      ) : null}
      <p className="text-ink">{c.text}</p>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-sm text-ink-soft">
          {c.name}
          {timezone && c.createdAt ? (
            <time dateTime={c.createdAt} className="ml-2 text-xs">
              {localClock(c.createdAt, timezone)}
            </time>
          ) : null}
        </span>
        <LikeButton
          sessionId={sessionId}
          commentId={c.id}
          likes={c.likes}
          liked={liked.has(c.id)}
          nowParam={nowParam}
        />
      </div>
    </li>
  );

  return (
    <section id="comments" aria-labelledby="comments-heading" className={cardClass('scroll-mt-20')}>
      <h2 id="comments-heading" className="text-base font-bold text-ink">
        Comments
      </h2>
      {needsApproval ? (
        <p className="text-sm text-ink-soft">The secretariat checks each one before it shows.</p>
      ) : null}

      <CommentComposer defaultOpen={Boolean(message && !message.good)} askHref={askHref}>
        {signedInAs ? (
          <form action="/api/comments" method="post" className="space-y-2">
            <input type="hidden" name="sessionId" value={sessionId} />
            {nowParam ? <input type="hidden" name="now" value={nowParam} /> : null}
            <label htmlFor="comment-text" className="block text-sm font-semibold text-ink">
              Your comment
            </label>
            <CommentStarters target="comment-text" />
            <textarea
              id="comment-text"
              name="text"
              required
              maxLength={MAX_COMMENT}
              rows={3}
              aria-describedby="comment-hint"
              className={fieldClass('block w-full p-3')}
            />
            <p id="comment-hint" className="text-xs text-ink-soft">
              Tap a start and finish the sentence, or write your own. Up to {MAX_COMMENT}{' '}
              characters.
            </p>
            <button type="submit" className={buttonClass('primary', 'lg')}>
              Post comment
            </button>
          </form>
        ) : (
          <p className="text-sm text-ink">
            Comments carry your name.{' '}
            <Link
              href={`/welcome?next=${encodeURIComponent(`/session/${sessionId}#comments`)}`}
              className="font-semibold text-primary"
            >
              Choose your name
            </Link>{' '}
            to post one.
          </p>
        )}
      </CommentComposer>

      {message ? (
        <p
          role={message.good ? 'status' : 'alert'}
          className={`mt-3 rounded-lg border p-3 text-sm font-semibold text-ink ${
            message.good ? 'border-success bg-success/10' : 'border-warning bg-warning/10'
          }`}
        >
          {message.text}
        </p>
      ) : null}

      {shown.length > 0 ? (
        <>
          <ul className="mt-4 space-y-2">{first.map(item)}</ul>
          {rest.length > 0 ? (
            <details className="mt-2">
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary">
                Show all comments ({shown.length})
              </summary>
              <ul className="mt-2 space-y-2">{rest.map(item)}</ul>
            </details>
          ) : null}
        </>
      ) : (
        <p className="mt-4 text-sm text-ink-soft">No comments yet. Be the first.</p>
      )}
    </section>
  );
}
