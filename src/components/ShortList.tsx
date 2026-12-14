'use client';

import { Children, useState, type ReactNode } from 'react';

/**
 * The first few items, with "Show all" to open the rest and "Show less" to
 * fold them away again. For short lists that can grow, like photo comments.
 */
export function ShortList({
  children,
  first = 3,
  className,
  noun = 'comments',
}: {
  children: ReactNode;
  first?: number;
  className?: string;
  noun?: string;
}) {
  const items = Children.toArray(children);
  const [open, setOpen] = useState(false);
  const hidden = items.length - first;
  return (
    <>
      <ul className={className}>{open ? items : items.slice(0, first)}</ul>
      {hidden > 0 ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="mt-1 min-h-11 text-sm font-semibold text-primary"
        >
          {open ? 'Show less' : `Show all ${items.length} ${noun}`}
        </button>
      ) : null}
    </>
  );
}
