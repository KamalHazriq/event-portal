'use client';

import { useState } from 'react';

type Filter = { key: string; label: string; count: number };

/**
 * The photo wall's day chips. Every photo is already on the page, so a tap only
 * hides the others: no trip to the server, so it changes at once. The address
 * keeps the day (?day=2), and without JavaScript the chips are plain links.
 */
export function PhotoDays({
  filters,
  initial,
  children,
}: {
  filters: Filter[];
  initial: string;
  children: React.ReactNode;
}) {
  const [chosen, setChosen] = useState(initial);
  const count = filters.find((f) => f.key === chosen)?.count ?? 0;

  const choose = (key: string) => {
    setChosen(key);
    const url = new URL(window.location.href);
    if (key === 'all') url.searchParams.delete('day');
    else url.searchParams.set('day', key);
    url.searchParams.delete('open');
    url.searchParams.delete('state');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}#wall`);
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
      <nav aria-label="Photos by day" className="-mx-1 flex flex-wrap gap-2 px-1">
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
      {count === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-ink-soft">
          No photos from that day.
        </p>
      ) : null}
      {/* widgets.css hides the photos of other days (.photo-days). */}
      <div className="photo-days" data-show={chosen}>
        {children}
      </div>
    </>
  );
}
