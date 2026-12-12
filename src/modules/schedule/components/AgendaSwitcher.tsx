'use client';

import { useState, type ReactNode } from 'react';

import { cardClass } from '@/components/ui/classes';

import { type ResolvedDay, type SessionStatus } from '../logic';
import { filterSessions } from '../search';
import { DayTabs } from './DayTabs';
import { SessionCard } from './SessionCard';

/**
 * The agenda's days, all rendered on the server up front, so switching day
 * is instant. The address follows the tab, so a reload or a shared link
 * lands on the same day.
 *
 * Above the days: a search box. Typing shows the matches from every day;
 * clearing goes back to the day.
 */
export function AgendaSwitcher({
  days,
  initial,
  panels,
  timezone,
  extraParams,
  statuses,
  linkSuffix,
}: {
  days: ResolvedDay[];
  initial: string;
  /** One panel per day id, plus "mine" for Favourites. */
  panels: Record<string, ReactNode>;
  timezone: string;
  extraParams: string;
  statuses: Record<string, SessionStatus>;
  linkSuffix: string;
}) {
  const [selected, setSelected] = useState(initial);
  const [query, setQuery] = useState('');
  const filtering = query.trim().length > 0;

  const select = (dayId: string) => {
    setSelected(dayId);
    setQuery('');
    try {
      window.history.replaceState(null, '', `/agenda?day=${dayId}${extraParams}`);
    } catch {
      // The day still changes on screen.
    }
  };

  const results = filtering
    ? days
        .map((d) => ({ day: d, sessions: filterSessions(d.sessions, query, []) }))
        .filter((r) => r.sessions.length > 0)
    : [];
  const count = results.reduce((n, r) => n + r.sessions.length, 0);

  return (
    <>
      <DayTabs
        days={days}
        selectedDayId={filtering ? '' : selected}
        showMine
        timezone={timezone}
        extraParams={extraParams}
        onSelect={select}
      />
      <div className="space-y-3" role="search">
        <label htmlFor="agenda-search" className="sr-only">
          Search sessions, speakers or rooms
        </label>
        <input
          id="agenda-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search sessions, speakers or rooms"
          autoComplete="off"
          enterKeyHint="search"
          className="block min-h-11 w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink placeholder:text-ink-soft"
        />
      </div>

      {filtering ? (
        <div className="agenda-panel space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="status" className="font-semibold text-ink">
              {count === 0
                ? 'Nothing matches.'
                : `${count} ${count === 1 ? 'session matches' : 'sessions match'}, from every day`}
            </p>
            <button
              type="button"
              onClick={() => setQuery('')}
              className="min-h-11 rounded-lg px-2 font-semibold text-primary underline"
            >
              Clear search
            </button>
          </div>
          {count === 0 ? (
            <p className={cardClass('text-ink-soft')}>
              Try another word, or a speaker&apos;s name. Clear the search to see each day again.
            </p>
          ) : (
            results.map(({ day, sessions }) => (
              <section key={day.id} aria-labelledby={`found-${day.id}`}>
                <h2 id={`found-${day.id}`} className="mb-2 text-lg font-bold text-ink">
                  {day.label}
                </h2>
                <ul className="grid gap-2 lg:grid-cols-2 lg:gap-3">
                  {sessions.map((s) => (
                    <SessionCard
                      key={s.id}
                      session={s}
                      status={statuses[s.id] ?? 'upcoming'}
                      linkSuffix={linkSuffix}
                    />
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      ) : (
        <div key={selected} className="agenda-panel">
          {panels[selected] ?? panels[initial]}
        </div>
      )}
    </>
  );
}
