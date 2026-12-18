import type { Comment, FeedbackSummary } from '@/data/types';
import { Icon } from '@/components/icons';
import { cardClass } from '@/components/ui/classes';

/** Fewer ratings than this and an average says little, so it stays hidden. */
const MIN_RATINGS = 3;

/**
 * On a session page after the event: how the room rated it and the comments
 * people liked most. Only approved comments, best liked first.
 */
export function HowItWent({
  summary,
  comments,
}: {
  summary: FeedbackSummary | null;
  comments: Comment[];
}) {
  const rated = summary && summary.averageRating !== null && summary.responses >= MIN_RATINGS;
  const top = comments
    .filter((c) => c.status === 'approved' && c.likes > 0)
    .sort((a, b) => b.likes - a.likes || a.createdAt.localeCompare(b.createdAt))
    .slice(0, 3);
  if (!rated && top.length === 0) return null;
  const average = rated ? summary.averageRating! : 0;
  const most = rated ? Math.max(1, ...Object.values(summary.ratingCounts)) : 1;

  return (
    <section aria-labelledby="went-h" className={cardClass()}>
      <h2 id="went-h" className="text-base font-bold text-ink">
        How it went
      </h2>
      {rated ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3">
          <p className="flex items-baseline gap-2">
            <span className="font-display text-4xl font-extrabold tabular-nums text-ink">
              {average.toFixed(1)}
            </span>
            <span className="text-sm text-ink-soft">
              out of 5, from {summary.responses} ratings
            </span>
          </p>
          {/* How many gave each number of stars, five at the top. */}
          <ul className="min-w-40 flex-1 space-y-1 text-xs" aria-label="Ratings by stars">
            {([5, 4, 3, 2, 1] as const).map((stars) => {
              const n = summary.ratingCounts[stars];
              return (
                <li key={stars} className="flex items-center gap-2">
                  <span className="w-6 shrink-0 tabular-nums text-ink-soft" aria-hidden="true">
                    {stars}★
                  </span>
                  <span className="sr-only">{stars} stars:</span>
                  <span className="h-1.5 flex-1 rounded-full bg-muted" aria-hidden="true">
                    <span
                      className="block h-full rounded-full bg-[#E2A93B]"
                      style={{ width: `${(n / most) * 100}%` }}
                    />
                  </span>
                  <span className="w-8 shrink-0 text-right tabular-nums text-ink">{n}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {top.length > 0 ? (
        <div className={rated ? 'mt-4 border-t border-line pt-3' : 'mt-3'}>
          <h3 className="text-sm font-semibold text-ink-soft">Most liked comments</h3>
          <ol className="mt-2 space-y-3">
            {top.map((c) => (
              <li key={c.id} className="text-sm">
                <p className="break-words text-ink">“{c.text}”</p>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-soft">
                  {c.name ? <span className="font-semibold">{c.name}</span> : null}
                  <span aria-hidden="true">·</span>
                  <Icon name="heart" filled className="size-3.5 text-rose-400" />
                  <span className="tabular-nums">
                    {c.likes} {c.likes === 1 ? 'like' : 'likes'}
                  </span>
                </p>
              </li>
            ))}
          </ol>
          <a href="#comments" className="mt-3 inline-block text-sm font-semibold text-primary">
            See all comments
          </a>
        </div>
      ) : null}
    </section>
  );
}
