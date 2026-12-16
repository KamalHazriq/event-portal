'use client';

import { useMemo, useState } from 'react';

import { fieldClass } from '@/components/ui/classes';

type Person = {
  id: string;
  name: string;
  staffNo: string;
  department: string;
  /** Job title, when the list has one: searchable, so "Head" or "Chief" finds the heads. */
  title?: string;
};

/**
 * Everyone as a tick list, for a bonus to many people: a search box narrows
 * it, "Tick all shown" ticks what is listed, and a count says how many are
 * ticked. The ticks are plain checkboxes named "ids", so the form sends them
 * as they are, also when a search hides some of them.
 */
export function BulkPicker({
  people,
  initial = [],
}: {
  people: Person[];
  /** Ticked when the page opens, such as the leaders already chosen. */
  initial?: string[];
}) {
  const [query, setQuery] = useState('');
  const [ticked, setTicked] = useState<Set<string>>(() => new Set(initial));
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return people;
    return people.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.staffNo.toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q) ||
        (p.title ?? '').toLowerCase().includes(q),
    );
  }, [people, query]);
  const shownIds = new Set(shown.map((p) => p.id));

  const toggle = (id: string, on: boolean) =>
    setTicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="block min-w-0 grow text-sm font-semibold text-ink">
          Find people
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, staff number, department or job title"
            className={fieldClass('mt-1 block w-full py-2')}
          />
        </label>
        <button
          type="button"
          onClick={() => setTicked((prev) => new Set([...prev, ...shown.map((p) => p.id)]))}
          className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm font-semibold text-ink"
        >
          Tick all shown
        </button>
        <button
          type="button"
          onClick={() => setTicked(new Set())}
          className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm font-semibold text-ink"
        >
          Untick all
        </button>
      </div>
      <p aria-live="polite" className="text-sm font-semibold text-ink">
        {ticked.size} ticked
      </p>
      {/* Everyone ticked so far, whatever the search shows, so a cleared search loses nobody. */}
      {ticked.size > 0 ? (
        <ul aria-label="Ticked people" className="flex flex-wrap gap-2">
          {people
            .filter((p) => ticked.has(p.id))
            .map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => toggle(p.id, false)}
                  aria-label={`Untick ${p.name}`}
                  className="flex min-h-11 items-center gap-2 rounded-full border border-primary bg-primary/10 px-3 text-sm font-semibold text-ink"
                >
                  {p.name}
                  <span aria-hidden="true" className="text-ink-soft">
                    ×
                  </span>
                </button>
              </li>
            ))}
        </ul>
      ) : null}
      <ul className="max-h-80 divide-y divide-line overflow-y-auto rounded-lg border border-line">
        {people.map((p) => (
          // Hidden by the search, but still in the form, so its tick is kept.
          <li key={p.id} hidden={!shownIds.has(p.id)}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5">
              <input
                type="checkbox"
                name="ids"
                value={p.id}
                checked={ticked.has(p.id)}
                onChange={(e) => toggle(p.id, e.target.checked)}
                className="size-5 shrink-0"
              />
              <span className="min-w-0">
                <span className="block font-semibold text-ink">{p.name}</span>
                <span className="block text-xs text-ink-soft">
                  {p.staffNo}
                  {p.department ? ` · ${p.department}` : ''}
                  {p.title ? ` · ${p.title}` : ''}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {shown.length === 0 ? <p className="text-sm text-ink-soft">Nobody matches.</p> : null}
    </div>
  );
}
