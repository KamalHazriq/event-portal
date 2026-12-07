import type { Metadata } from 'next';
import Link from 'next/link';

import { Icon } from '@/components/icons';
import { notFound } from 'next/navigation';

import { AutoRefresh } from '@/components/AutoRefresh';
import { getEventConfig } from '@/lib/config';
import { shortDepartment } from '@/lib/departments';
import { filterBoard, leaderboardView, pageOf, type PersonRow } from '@/modules/points/logic';
import { currentPlayer, loadScoreboard } from '@/modules/points/server';
import { PointsTips } from '@/modules/points/components/PointsTips';
import { tipsFor } from '@/modules/points/tips-server';
import { pageNowParam } from '@/lib/test-clock-server';
import { resolveEventNow } from '@/lib/time';
import { readNowParam } from '@/modules/schedule/logic';
import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Leaderboard' };

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = getEventConfig();
  if (!config.features.leaderboard) notFound();

  // The shared copy (a few seconds old at most): every phone here refreshes
  // every 20 seconds, and each fresh count is a dozen database reads.
  const [board, me, params] = await Promise.all([
    loadScoreboard({ shared: true }),
    currentPlayer(),
    searchParams,
  ]);
  // Everyone with points, in order. Ties share a rank. The short view is the top
  // ten plus your own part of the list; ?all=1 shows everyone.
  const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v.slice(0, 60) : '');
  const query = one(params.q).trim();
  const department = one(params.dept).trim();
  const searching = Boolean(query || department);
  const showAll = params.all === '1' || searching;
  const view = leaderboardView(board.people, me?.id);
  // Your own place, at the top, with what you can still do for points today.
  const mine = me ? (board.people.find((p) => p.attendeeId === me.id) ?? null) : null;
  const now = resolveEventNow({
    timezone: config.event.timezone,
    overrideParam: await pageNowParam(readNowParam(params.now)),
  });
  const tips = await tipsFor(me, now).catch(() => []);
  const shortView = !showAll && view.hidden > 0;
  const departmentOf = (d: string) => shortDepartment(config, d);
  const departments = [...new Set(board.people.map((p) => departmentOf(p.department)))]
    .filter(Boolean)
    .sort();
  const matches = searching
    ? filterBoard(board.people, { query, department, departmentOf })
    : board.people;
  const paged = pageOf(matches, Number(one(params.page)) || 1);
  const pageLink = (page: number) => {
    const qs = new URLSearchParams({ all: '1' });
    if (query) qs.set('q', query);
    if (department) qs.set('dept', department);
    if (page > 1) qs.set('page', String(page));
    return `/leaderboard?${qs}`;
  };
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
      {/* No refresh while someone is searching: it would reset what they typed. */}
      <AutoRefresh intervalMs={20_000} enabled={!searching} />

      <header>
        <h1 className="text-2xl font-bold text-ink">Leaderboard</h1>
        <p className="mt-1 text-ink-soft">Points for arriving, feedback, polls and photos.</p>
      </header>

      {/* You, first. */}
      <section
        aria-label="Your place"
        className="flex flex-wrap items-center gap-4 rounded-2xl border-2 border-primary bg-primary/10 p-4"
      >
        {me ? (
          <>
            <span className="grid size-14 shrink-0 place-items-center rounded-full bg-primary font-display text-xl font-bold tabular-nums text-on-primary">
              {mine ? `#${mine.rank}` : <Icon name="star" className="size-6" />}
            </span>
            <span className="min-w-0 grow">
              <span className="block font-semibold text-ink">{me.name}</span>
              <span className="block text-sm text-ink-soft">
                {mine ? `${mine.points} points` : 'Not ranked yet: earn your first points below.'}
              </span>
            </span>
            <Link href="/me" className={buttonClass('primary', 'md')}>
              My points
            </Link>
          </>
        ) : (
          <>
            <span className="min-w-0 grow font-semibold text-ink">
              Pick your name to earn points for you and your department.
            </span>
            <Link href="/me" className={buttonClass('primary', 'md')}>
              Join the leaderboard
            </Link>
          </>
        )}
      </section>

      <PointsTips tips={tips} />

      {board.people.length > 0 ? (
        <form
          method="get"
          action="/leaderboard"
          role="search"
          aria-label="Find someone on the leaderboard"
          className="grid gap-2 sm:grid-cols-[1fr_auto_auto]"
        >
          <input type="hidden" name="all" value="1" />
          <label className="sr-only" htmlFor="lb-q">
            Name
          </label>
          <input
            id="lb-q"
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Search a name"
            autoComplete="off"
            className={fieldClass('w-full')}
          />
          <label className="sr-only" htmlFor="lb-dept">
            Department
          </label>
          <select
            id="lb-dept"
            name="dept"
            defaultValue={department}
            className={fieldClass('w-full sm:w-auto')}
          >
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <button type="submit" className={buttonClass('primary', 'md')}>
            Search
          </button>
        </form>
      ) : null}

      <section aria-labelledby="people">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="people" className="text-sm font-semibold text-ink-soft">
            {searching
              ? `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}`
              : shortView
                ? 'Top 10, by points'
                : 'Everyone, by points'}
          </h2>
          {searching ? (
            <Link href="/leaderboard" className="text-sm font-semibold text-primary">
              Clear the search
            </Link>
          ) : null}
        </div>
        {board.people.length === 0 ? (
          <p className={cardClass('text-ink-soft')}>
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
            <Link href="/leaderboard?all=1" className={buttonClass('secondary', 'md', 'mt-4')}>
              Show everyone ({board.people.length})
            </Link>
          </>
        ) : matches.length === 0 ? (
          <p className={cardClass('text-ink-soft')}>Nobody matches. Try part of a name.</p>
        ) : (
          <>
            <ol className="stagger space-y-2">{paged.items.map(row)}</ol>
            {paged.pages > 1 ? (
              <nav
                aria-label="Pages"
                className="mt-4 flex flex-wrap items-center justify-between gap-2"
              >
                {paged.page > 1 ? (
                  <Link href={pageLink(paged.page - 1)} className={buttonClass('secondary', 'md')}>
                    Previous
                  </Link>
                ) : (
                  <span />
                )}
                <span className="text-sm tabular-nums text-ink-soft">
                  Page {paged.page} of {paged.pages}
                </span>
                {paged.page < paged.pages ? (
                  <Link href={pageLink(paged.page + 1)} className={buttonClass('secondary', 'md')}>
                    Next
                  </Link>
                ) : (
                  <span />
                )}
              </nav>
            ) : null}
            {!searching && view.hidden > 0 ? (
              <Link href="/leaderboard" className={buttonClass('secondary', 'md', 'mt-4')}>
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
