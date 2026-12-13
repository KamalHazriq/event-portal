'use client';

import { useState, type ReactNode } from 'react';

/**
 * Hidden content with a button under it: "Show all …" opens it, and the same
 * button, now below what opened, reads "Show fewer".
 */
export function ShowMore({
  label,
  children,
  aside,
}: {
  label: string;
  children: ReactNode;
  /** A short note on the same line as the button, at the other end. */
  aside?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {open ? children : null}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="cursor-pointer pb-1 pt-1.5 text-sm font-semibold text-primary"
        >
          {open ? 'Show fewer' : label}
        </button>
        {aside}
      </div>
    </>
  );
}
