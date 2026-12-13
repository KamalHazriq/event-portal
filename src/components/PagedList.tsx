'use client';

import { Children, useState, type ReactNode } from 'react';

import { buttonClass } from '@/components/ui/classes';

/**
 * A long list shown one page at a time, with Previous and Next buttons and
 * "Page 2 of 5" between them. A talk with hundreds of comments still opens
 * quickly and stays easy to scroll on a phone.
 */
export function PagedList({
  children,
  pageSize = 10,
  className,
  label,
}: {
  children: ReactNode;
  pageSize?: number;
  className?: string;
  /** What the pages are, for screen readers ("Comments pages"). */
  label: string;
}) {
  const items = Children.toArray(children);
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const [page, setPage] = useState(1);
  const current = Math.min(page, pages);
  const start = (current - 1) * pageSize;

  return (
    <>
      <ul className={className}>{items.slice(start, start + pageSize)}</ul>
      {pages > 1 ? (
        <nav aria-label={label} className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setPage(current - 1)}
            disabled={current <= 1}
            className={buttonClass('secondary', 'md', 'disabled:opacity-40')}
          >
            Previous
          </button>
          <p aria-live="polite" className="text-sm text-ink-soft">
            Page {current} of {pages}
          </p>
          <button
            type="button"
            onClick={() => setPage(current + 1)}
            disabled={current >= pages}
            className={buttonClass('secondary', 'md', 'disabled:opacity-40')}
          >
            Next
          </button>
        </nav>
      ) : null}
    </>
  );
}
