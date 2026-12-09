'use client';

import { useState, type ReactNode } from 'react';

/**
 * Hidden content with a button under it: "Show all …" opens it, and the same
 * button, now below what opened, reads "Show fewer".
 */
export function ShowMore({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {open ? children : null}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="mt-2 cursor-pointer pb-1 pt-1.5 text-sm font-semibold text-primary"
      >
        {open ? 'Show fewer' : label}
      </button>
    </>
  );
}
