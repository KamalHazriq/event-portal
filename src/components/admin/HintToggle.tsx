'use client';

import { useId, useState, type ReactNode } from 'react';

/**
 * The title row of a secretariat page, with the longer explanation behind a
 * small "?" that opens on tap, so the page leads with what to do.
 */
export function HintToggle({
  heading,
  sub,
  children,
}: {
  heading: ReactNode;
  /** A short line kept in view under the title. */
  sub?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <div className="flex items-center gap-3">
        {heading}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          aria-label={open ? 'Hide what this page is for' : 'What is this page for?'}
          onClick={() => setOpen((v) => !v)}
          className={`ml-auto grid size-9 shrink-0 place-items-center rounded-full border text-base font-bold transition-colors ${
            open
              ? 'border-[#F7D57A] bg-[#F7D57A] text-[#0B1F45]'
              : 'border-white/30 bg-white/10 text-white hover:border-[#F7D57A]'
          }`}
        >
          ?
        </button>
      </div>
      {sub}
      <div
        id={id}
        hidden={!open}
        className="mt-3 max-w-3xl text-sm text-white/85 [&_a]:text-[#F7D57A]"
      >
        {children}
      </div>
    </>
  );
}
