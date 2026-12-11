'use client';

import { useState, type ReactNode } from 'react';

import type { SessionType } from '@/lib/event-schema';
import { cardClass } from '@/components/ui/classes';

import { sessionTypeLabel, type ResolvedDay, type SessionStatus } from '../logic';
import { filterSessions } from '../search';
import { DayTabs } from './DayTabs';
import { SessionCard } from './SessionCard';

/**
 * The agenda's days, all rendered on the server up front, so switching day
 * is instant. The address follows the tab, so a reload or a shared link
 * lands on the same day.
 *
 * Above the days: a search box and a chip for each kind of session (each in
 * its own colour, so the chips are the colour key too). Typing or picking a
 * kind shows the matches from every day; clearing goes back to the day.
 */
export function AgendaSwitcher({
  days,
  initial,
  panels,
  timezone,
  extraParams,
  types,
  statuses,
  linkSuffix,
}: {
  days: ResolvedDay[];
  initial: string;
  /** One panel per day id, plus "mine" for Favourites. */
  panels: Record<string, ReactNode>;
  timezone: string;
  extraParams: string;
  /** The kinds of session on the agenda, for the filter chips. */
  types: SessionType[];
  statuses: Record<string, SessionStatus>;
  linkSuffix: string;
}) {
  const [selected, setSelected] = useState(initial);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<SessionType[]>([]);
  const filtering = query.trim().length > 0 || picked.length > 0;

  const select = (dayId: string) => {
    setSelected(dayId);
    setQuery('');
    setPicked([]);
    try {
      window.history.replaceState(null, '', `/agenda?day=${dayId}${extraParams}`);
    } catch {
      // The day still changes on screen.
    }
  };

  const toggle = (type: SessionType) =>
    setPicked((now) => (now.includes(type) ? now.filter((t) => t !== type) : [...now, type]));

  const results = filtering
    ? days
        .map((d) => ({ day: d, sessions: filterSessions(d.sessions, query, picked) }))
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
        {types.length > 1 ? (
          <div role="group" aria-label="Show only" className="flex flex-wrap gap-2">
            {types.map((type) => {
              const on = picked.includes(type);
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(type)}
                  data-type={type}
                  className={`pressable inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition-colors ${
                    on
                      ? 'border-[var(--type)] bg-[color-mix(in_srgb,var(--type)_22%,transparent)] text-ink'
                      : 'border-line bg-surface text-ink-soft hover:border-[var(--type)]'
                  }`}
                >
                  <span aria-hidden="true" className="size-2.5 rounded-full bg-[var(--type)]" />
                  {sessionTypeLabel(type)}
                </button>
              );
            })}
          </div>
        ) : null}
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
              onClick={() => {
                setQuery('');
                setPicked([]);
              }}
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
