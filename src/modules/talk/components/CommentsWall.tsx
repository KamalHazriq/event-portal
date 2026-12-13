import Link from 'next/link';

import { PagedList } from '@/components/PagedList';
import { CommentStarters } from './CommentStarters';
import { FocusOnHash } from './FocusOnHash';
import { LikeButton } from './LikeButton';

import type { Comment } from '@/data/types';

import { COMMENT_MESSAGES, MAX_COMMENT, publicComments } from '../logic';
import { localClock } from '@/modules/reports/logic';
import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';

/**
 * The comments on a talk: the comment box, open and ready, then every
 * comment, ten to a page. Each post comes back to #comments with a short
 * state code.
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
}) {
  const mine = deviceId
    ? comments.filter((c) => c.deviceId === deviceId && c.status === 'pending')
    : [];
  const shown = [...mine, ...publicComments(comments)];
  const liked = new Set(likedIds);
  const message = state ? COMMENT_MESSAGES[state] : undefined;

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

  const form = signedInAs ? (
    <form action="/api/comments" method="post" className="space-y-2">
      <FocusOnHash hash="comment-write" target="comment-text" />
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
        Tap a start and finish the sentence, or write your own. Up to {MAX_COMMENT} characters.
      </p>
      <button type="submit" className={buttonClass('primary', 'md')}>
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
  );

  const list =
    shown.length > 0 ? (
      <PagedList className="space-y-2" label="Comment pages">
        {shown.map(item)}
      </PagedList>
    ) : (
      <p className="text-sm text-ink-soft">No comments yet. Be the first.</p>
    );

  return (
    <section id="comments" aria-labelledby="comments-heading" className={cardClass('scroll-mt-20')}>
      <h2 id="comments-heading" className="text-base font-bold text-ink">
        Comments
      </h2>
      {needsApproval ? (
        <p className="text-sm text-ink-soft">The secretariat checks each one before it shows.</p>
      ) : null}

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

      <div id="comment-write" className="mt-3 scroll-mt-20">
        {form}
      </div>

      <h3 className="mt-5 text-sm font-bold text-ink">All comments ({shown.length})</h3>
      <div id="comment-list" className="mt-2">
        {list}
      </div>
    </section>
  );
}
