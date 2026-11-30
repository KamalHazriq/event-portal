import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AutoRefresh } from '@/components/AutoRefresh';
import { getEventConfig } from '@/lib/config';
import { shortDepartment } from '@/lib/departments';
import { leaderboardView, type PersonRow } from '@/modules/points/logic';
import { currentPlayer, loadScoreboard } from '@/modules/points/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Leaderboard' };

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = getEventConfig();
  if (!config.features.leaderboard) notFound();

  const [board, me, params] = await Promise.all([loadScoreboard(), currentPlayer(), searchParams]);
  // Everyone with points, in order. Ties share a rank. The short view is the top
  // ten plus your own part of the list; ?all=1 shows everyone.
  const showAll = params.all === '1';
  const view = leaderboardView(board.people, me?.id);
  const shortView = !showAll && view.hidden > 0;
  const tiedAt = (rank: number) => board.people.filter((r) => r.rank === rank).length > 1;
  const row = (r: PersonRow) => (
    <Row
      key={r.attendeeId}
      row={r}
      tied={tiedAt(r.rank)}
      isMe={r.attendeeId === me?.id}
      department={shortDepartment(config, r.department)}
    />
  );

  return (
    <div className="space-y-8">
      <AutoRefresh intervalMs={20_000} enabled />

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Taking part</p>
          <h1 className="mt-1 text-2xl font-bold text-ink">Leaderboard</h1>
          <p className="mt-1 text-ink-soft">
            Points for arriving, feedback, polls and photos. Updates as you go.
          </p>
        </div>
        <Link
          href="/me"
          className="btn-primary inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-bold text-on-primary no-underline"
        >
          {me ? 'My points' : 'Join the leaderboard'}
        </Link>
      </header>

      <section aria-labelledby="people">
        <h2 id="people" className="mb-3 text-sm font-semibold text-ink-soft">
          {shortView ? 'Top 10, by points' : 'Everyone, by points'}
        </h2>
        {board.people.length === 0 ? (
          <p className="rounded-xl border border-line bg-surface p-4 text-ink-soft">
            No points yet. Be the first: join, then send a feedback form or answer a poll.
          </p>
        ) : shortView ? (
          <>
            <ol className="stagger space-y-2">{view.top.map(row)}</ol>
            {view.nearMe.length > 0 ? (
              <>
                {view.gapBeforeMe ? (
                  <p aria-hidden="true" className="py-1 text-center text-xl text-ink-soft">
                    ⋮
                  </p>
                ) : null}
                <ol aria-label="Your place" className="mt-2 space-y-2">
                  {view.nearMe.map(row)}
                </ol>
              </>
            ) : null}
            <Link
              href="/leaderboard?all=1"
              className="mt-4 inline-flex min-h-11 items-center rounded-lg border border-line px-4 font-semibold text-ink no-underline hover:border-primary"
            >
              Show everyone ({board.people.length})
            </Link>
          </>
        ) : (
          <>
            <ol className="stagger space-y-2">{board.people.map(row)}</ol>
            {view.hidden > 0 ? (
              <Link
                href="/leaderboard"
                className="mt-4 inline-flex min-h-11 items-center rounded-lg border border-line px-4 font-semibold text-ink no-underline hover:border-primary"
              >
                Show the top 10 only
              </Link>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}

function Row({
  row,
  tied,
  isMe,
  department,
}: {
  row: PersonRow;
  tied: boolean;
  isMe: boolean;
  department: string;
}) {
  return (
    <li
      aria-current={isMe ? 'true' : undefined}
      className={`flex items-center gap-3 rounded-xl border p-3 ${
        isMe ? 'border-primary bg-primary/10' : 'border-line bg-surface'
      }`}
    >
      <span
        className={`flex size-10 shrink-0 items-center justify-center rounded-full font-bold tabular-nums ${
          row.rank <= 3 ? 'bg-primary text-on-primary' : 'bg-muted text-ink'
        }`}
      >
        {/* A shared place reads "=5", which says "tied" without a badge on every row. */}
        <span aria-hidden="true">
          {tied ? '=' : ''}
          {row.rank}
        </span>
        <span className="sr-only">{tied ? `Joint number ${row.rank}` : `Number ${row.rank}`}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold text-ink">
          {row.name}
          {isMe ? (
            <span className="ml-2 rounded bg-primary px-1.5 py-0.5 align-middle text-xs font-bold text-on-primary">
              You
            </span>
          ) : null}
        </span>
        <span className="block text-sm text-ink-soft">{department}</span>
      </span>
      <span className="shrink-0 text-lg font-bold tabular-nums text-ink">{row.points}</span>
    </li>
  );
}
