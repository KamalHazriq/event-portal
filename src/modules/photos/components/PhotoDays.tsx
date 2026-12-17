'use client';

import { useEffect, useRef, useState } from 'react';

import { applySort, isWallSort, SORTS, type WallSort } from './wall-order';

type Filter = { key: string; label: string; count: number };

/**
 * The photo wall's day chips. Every photo is already on the page, so a tap only
 * hides the others: no trip to the server, so it changes at once. The address
 * keeps the day (?day=2), and without JavaScript the chips are plain links.
 */
export function PhotoDays({
  filters,
  initial,
  initialSort,
  children,
}: {
  filters: Filter[];
  initial: string;
  /** From ?sort=, so a shared or reloaded address keeps the order. */
  initialSort: string;
  children: React.ReactNode;
}) {
  const [chosen, setChosen] = useState(initial);
  const [sort, setSort] = useState<WallSort>(isWallSort(initialSort) ? initialSort : 'recent');
  const wall = useRef<HTMLDivElement>(null);
  // Every render, so photos that arrive with a refresh take their place too.
  useEffect(() => {
    if (wall.current) applySort(wall.current, sort);
  });
  const count = filters.find((f) => f.key === chosen)?.count ?? 0;

  /** Keeps the day and the sort in the address, without a trip to the server. */
  const remember = (day: string, order: WallSort) => {
    const url = new URL(window.location.href);
    if (day === 'all') url.searchParams.delete('day');
    else url.searchParams.set('day', day);
    if (order === 'recent') url.searchParams.delete('sort');
    else url.searchParams.set('sort', order);
    url.searchParams.delete('open');
    url.searchParams.delete('state');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}#wall`);
  };
  const choose = (key: string) => {
    setChosen(key);
    remember(key, sort);
  };

  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="wall" className="text-lg font-bold text-ink">
          On the wall
        </h2>
        <span className="text-sm tabular-nums text-ink-soft" aria-live="polite">
          {count} {count === 1 ? 'photo' : 'photos'}
        </span>
      </div>
      <div className="-mx-1 flex flex-wrap items-center gap-2 px-1">
        <nav aria-label="Photos by day" className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <a
              key={f.key}
              href={f.key === 'all' ? '/photos#wall' : `/photos?day=${f.key}#wall`}
              onClick={(event) => {
                event.preventDefault();
                choose(f.key);
              }}
              aria-current={chosen === f.key ? 'page' : undefined}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold no-underline ${
                chosen === f.key
                  ? 'border-primary bg-primary text-on-primary'
                  : 'border-line bg-surface text-ink hover:border-primary'
              }`}
            >
              {f.label}
              <span className="tabular-nums opacity-80">{f.count}</span>
            </a>
          ))}
        </nav>
        <label className="ml-auto inline-flex items-center gap-2 text-sm font-semibold text-ink">
          Sort
          <select
            value={sort}
            onChange={(event) => {
              const next = event.target.value as WallSort;
              setSort(next);
              remember(chosen, next);
            }}
            className="min-h-11 rounded-full border border-line bg-surface px-3 text-sm font-semibold text-ink"
          >
            {SORTS.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {count === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-ink-soft">
          No photos from that day.
        </p>
      ) : null}
      {/* widgets.css hides the photos of other days (.photo-days). */}
      <div ref={wall} className="photo-days" data-show={chosen}>
        {children}
      </div>
    </>
  );
}
