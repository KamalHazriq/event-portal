import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AutoRefresh } from '@/components/AutoRefresh';
import { getEventConfig } from '@/lib/config';
import { standingOf, type PersonRow } from '@/modules/points/logic';
import {
  currentPlayer,
  finalScoreboard,
  loadScoreboard,
  readFinal,
  readFreeze,
} from '@/modules/points/server';
import { buttonClass } from '@/components/ui/classes';
import { PageHero } from '@/components/PageHero';
import { CountUp } from '@/modules/look/CountUp';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Leaderboard' };

/**
 * Your own place, quiz-show style: your points, your place and who is just
 * above you. Everyone sees only this, the secretariat too. The full list is
 * on the Secretariat's Points page and on the big screen.
 */
export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = getEventConfig();
  if (!config.features.leaderboard) notFound();

  // The shared copy (a few seconds old at most): every phone here refreshes
  // every 20 seconds, and each fresh count is a dozen database reads.
  const [board, me, freeze, final, params] = await Promise.all([
    loadScoreboard({ shared: true }),
    currentPlayer(),
    readFreeze(),
    readFinal(),
    searchParams,
  ]);

  // After the closing: the standings as revealed, for everyone, with a tab
  // for the live points that keep counting.
  if (final.shown && final.final) {
    const finalBoard = await finalScoreboard(final.final);
    const live = params.view === 'live';
    return (
      <div className="space-y-6">
        <AutoRefresh intervalMs={20_000} />
        <PageHero title="Leaderboard" icon="crown" />
        <nav aria-label="Which points" className="flex gap-2">
          <Link
            href="/leaderboard"
            aria-current={live ? undefined : 'page'}
            className={buttonClass(live ? 'secondary' : 'primary', 'md')}
          >
            Final standings
          </Link>
          <Link
            href="/leaderboard?view=live"
            aria-current={live ? 'page' : undefined}
            className={buttonClass(live ? 'primary' : 'secondary', 'md')}
          >
            Live points
          </Link>
        </nav>
        {live ? (
          <>
            <p className="text-sm text-ink-soft">
              Points still count after the event, for fun. The final standings do not change.
            </p>
            <MyStanding name={me?.name ?? null} standing={standingOf(board.people, me?.id)} />
          </>
        ) : (
          <>
            <p
              role="status"
              className="rounded-lg border border-line bg-surface p-3 text-center font-semibold text-ink"
            >
              The final standings, as revealed at the closing.
            </p>
            {me ? (
              <MyStanding name={me.name} standing={standingOf(finalBoard.people, me.id)} final />
            ) : null}
            <FullList rows={finalBoard.people} meId={me?.id ?? null} />
          </>
        )}
      </div>
    );
  }

  const standing = standingOf(board.people, me?.id);

  return (
    <div className="space-y-6">
      <AutoRefresh intervalMs={20_000} />
      <PageHero title="Leaderboard" icon="crown" />
      {freeze.locked ? (
        <Locked
          name={me?.name ?? null}
          points={me ? (board.scores.get(me.id)?.total ?? 0) : null}
        />
      ) : (
        <>
          {board.frozenAt ? (
            <p
              role="status"
              className="rounded-lg border border-line bg-surface p-3 text-center font-semibold text-ink"
            >
              These are the final points.
            </p>
          ) : null}
          <MyStanding name={me?.name ?? null} standing={standing} final={Boolean(board.frozenAt)} />
        </>
      )}
    </div>
  );
}

/** Everyone's final points, best first, with this person marked. */
function FullList({ rows, meId }: { rows: PersonRow[]; meId: string | null }) {
  const medal = (rank: number) =>
    rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : null;
  return (
    <section aria-labelledby="everyone-h">
      <h2 id="everyone-h" className="text-lg font-bold text-ink">
        Everyone ({rows.length})
      </h2>
      <ol className="mt-3 overflow-hidden rounded-2xl border border-line bg-surface">
        {rows.map((row) => {
          const mine = row.attendeeId === meId;
          return (
            <li
              key={row.attendeeId}
              aria-current={mine ? 'true' : undefined}
              className={`flex items-center gap-3 border-t border-line px-4 py-2.5 first:border-t-0 ${
                mine ? 'bg-primary/15' : ''
              }`}
            >
              <span className="w-9 shrink-0 text-right font-bold tabular-nums text-ink-soft">
                {medal(row.rank) ? (
                  <span role="img" aria-label={`Place ${row.rank}`}>
                    {medal(row.rank)}
                  </span>
                ) : (
                  row.rank
                )}
              </span>
              <span className="min-w-0 grow">
                <span className="block truncate font-semibold text-ink">
                  {row.name}
                  {mine ? <span className="text-primary"> (you)</span> : null}
                </span>
                {row.department ? (
                  <span className="block truncate text-sm text-ink-soft">{row.department}</span>
                ) : null}
              </span>
              <span className="shrink-0 font-bold tabular-nums text-ink">{row.points}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * Before the podium: the points are final and each place stays a secret, so
 * nobody can work out the winners from their phone.
 */
function Locked({ name, points }: { name: string | null; points: number | null }) {
  return (
    <section
      aria-label="Your points"
      className="rounded-2xl border-2 border-[#E2A93B] bg-[#E2A93B]/10 p-5 text-center sm:p-8"
    >
      <p aria-hidden="true" className="text-5xl">
        🔒
      </p>
      <p className="mt-2 text-xl font-bold text-ink sm:text-2xl">The points are final</p>
      <p className="mt-2 text-base text-ink">
        The leaderboard is locked. The winners are revealed on stage.
      </p>
      {name && points !== null ? (
        <>
          <p className="mt-5 text-sm font-semibold text-ink-soft">{name}, your points</p>
          <p className="mt-1 font-display text-6xl font-extrabold leading-none tabular-nums text-ink">
            {points}
          </p>
        </>
      ) : null}
    </section>
  );
}

/** Your place on its own, like a quiz show: points, place, and who is just above you. */
function MyStanding({
  name,
  standing,
  final = false,
}: {
  name: string | null;
  standing: ReturnType<typeof standingOf>;
  /** The points are frozen: the wording says how it ended, not "keep going". */
  final?: boolean;
}) {
  if (!name) {
    return (
      <section
        aria-label="Your place"
        className="rounded-2xl border-2 border-primary bg-primary/10 p-5 text-center"
      >
        <p className="font-semibold text-ink">
          Type your staff number to earn points for you and your department.
        </p>
        <Link href="/me" className={buttonClass('primary', 'lg', 'mt-4')}>
          Join the leaderboard
        </Link>
      </section>
    );
  }
  return (
    <section
      aria-label="Your place"
      className="rounded-2xl border-2 border-primary bg-primary/10 p-5 text-center sm:p-8"
    >
      <p className="text-sm font-semibold text-ink-soft">{name}, your points</p>
      <p className="mt-1 font-display text-6xl font-extrabold leading-none tabular-nums text-ink sm:text-7xl">
        <CountUp value={standing?.points ?? 0} />
      </p>
      {standing ? (
        <>
          <p className="mt-5 text-xl font-bold text-ink sm:text-2xl">
            You are {standing.tied ? 'joint ' : ''}
            <span className="text-primary">#{standing.rank}</span> out of {standing.of}
          </p>
          <p className="mt-2 text-base text-ink">
            {standing.ahead ? (
              <>
                You {final ? 'finished' : 'are'}{' '}
                <b className="tabular-nums">{standing.ahead.gap}</b>{' '}
                {standing.ahead.gap === 1 ? 'point' : 'points'} behind <b>{standing.ahead.name}</b>
              </>
            ) : standing.tied ? (
              final ? (
                'You share first place. Congratulations!'
              ) : (
                'You share first place. One more point puts you ahead.'
              )
            ) : final ? (
              'You are the champion. Congratulations!'
            ) : (
              'You are in the lead. Keep going!'
            )}
          </p>
        </>
      ) : (
        <p className="mt-4 text-base text-ink">
          {final
            ? 'No points this time. Thank you for coming!'
            : 'Not on the board yet: earn your first points below.'}
        </p>
      )}
      <Link href="/me" className={buttonClass('secondary', 'md', 'mt-5')}>
        How my points add up
      </Link>
    </section>
  );
}
