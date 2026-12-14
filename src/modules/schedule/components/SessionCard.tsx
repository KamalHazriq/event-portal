import Link from 'next/link';

import { formatTimeRange } from '@/lib/time';

import type { ResolvedSession, SessionStatus } from '../logic';
import { FavouriteStar } from './FavouriteStar';
import { SpeakerNames } from './SpeakerList';
import { StatusBadge } from './StatusBadge';
import { cardClass } from '@/components/ui/classes';
import { Icon } from '@/components/icons';

/**
 * One row in the agenda.
 *
 * The whole card is the link, so it is easy to hit with a thumb. Breaks and
 * meals are quieter than working sessions, and a live session gets a coloured
 * edge so you can find it while walking into the room.
 */
export function SessionCard({
  session,
  status,
  /** Pass a query string such as "?now=..." so a dev override survives taps. */
  linkSuffix = '',
  toRate = false,
  ratePoints = 0,
}: {
  session: ResolvedSession;
  status: SessionStatus;
  linkSuffix?: string;
  /** Finished and not rated yet by this person: a gold edge and a "Not rated yet" tag. */
  toRate?: boolean;
  ratePoints?: number;
}) {
  const quiet = session.type === 'break' || session.type === 'logistics';
  const starrable = !quiet && session.type !== 'meal';
  // Meals and breaks stand out in gold, so the gaps in the day are easy to spot.
  const golden = session.type === 'meal' || session.type === 'break';
  const startTime = formatTimeRange(session.start, session.end).split(' to ')[0];
  // Every talk is in the same hall, so the room only shows for meals.
  const room = session.type === 'meal' ? session.room : '';

  return (
    <li
      data-status={status}
      data-type={session.type}
      className="relative lg:grid lg:grid-cols-[9rem_1fr] lg:items-stretch lg:gap-5"
    >
      {/* On a laptop the time stands on the left, the session on the right. */}
      <div className="hidden pt-4 text-right lg:block">
        {/* The start time only: the next card shows when this one ends. */}
        <p className="font-mono text-base font-bold tabular-nums text-ink">{startTime}</p>
      </div>
      <Link
        href={`/session/${session.id}${linkSuffix}`}
        className={[
          // The same height for every card, so the grid reads evenly.
          'flex h-full min-h-[5.5rem] flex-col rounded-lg border p-3 no-underline sm:p-4',
          'hover:border-primary focus-visible:border-primary',
          // A finished session sits on a plain background with a dashed edge and says
          // "Finished". No fading, so its text keeps full contrast.
          status === 'live'
            ? 'session-live border-live bg-surface'
            : toRate
              ? 'border-2 border-[#E2A93B] bg-[#E2A93B]/10'
              : status === 'past'
                ? 'border-dashed border-line bg-transparent'
                : golden
                  ? 'border-[#E2A93B]/45 bg-[#E2A93B]/10'
                  : 'border-line bg-surface',
        ].join(' ')}
      >
        <div className={`flex flex-wrap items-center gap-2 ${starrable ? 'pr-10' : ''}`}>
          <span className="text-sm font-semibold tabular-nums text-ink-soft lg:hidden">
            {startTime}
          </span>
          <StatusBadge status={status} />
          {toRate ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E2A93B] px-2 py-0.5 text-xs font-bold text-[#0B1F4D]">
              <Icon name="star" className="size-3.5" />
              Not rated yet{ratePoints > 0 ? ` · +${ratePoints}` : ''}
            </span>
          ) : null}
        </div>

        <h3
          className={[
            'mt-1 text-base leading-snug text-ink',
            quiet ? 'font-medium' : 'font-bold',
          ].join(' ')}
        >
          {session.title}
        </h3>

        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <SpeakerNames speakers={session.speakers} />
          {session.speakers.length > 0 && room ? (
            <span aria-hidden="true" className="text-ink-soft">
              /
            </span>
          ) : null}
          {room ? <span className="text-sm text-ink-soft">{room}</span> : null}
        </div>
      </Link>
      {starrable ? (
        <div className="absolute top-1 right-1">
          <FavouriteStar sessionId={session.id} title={session.title} />
        </div>
      ) : null}
    </li>
  );
}

/** A plain list of cards, with the status worked out for each one. */
export function SessionList({
  sessions,
  statusOf,
  linkSuffix = '',
  emptyMessage = 'Nothing scheduled.',
  toRate,
  ratePoints = 0,
}: {
  sessions: ResolvedSession[];
  statusOf: (session: ResolvedSession) => SessionStatus;
  linkSuffix?: string;
  emptyMessage?: string;
  /** Finished talks this person has not rated yet. */
  toRate?: Set<string>;
  ratePoints?: number;
}) {
  if (sessions.length === 0) {
    return <p className={cardClass('text-ink-soft')}>{emptyMessage}</p>;
  }

  return (
    // A timeline: a gold line down the side, a dot for each session, the live one glowing.
    <ul className="agenda-timeline stagger space-y-2 lg:space-y-3">
      {sessions.map((session) => (
        <SessionCard
          key={session.id}
          session={session}
          status={statusOf(session)}
          linkSuffix={linkSuffix}
          toRate={toRate?.has(session.id) ?? false}
          ratePoints={ratePoints}
        />
      ))}
    </ul>
  );
}
