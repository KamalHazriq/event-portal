'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { buttonClass } from '@/components/ui/classes';

/**
 * The two ways to take part in a talk, side by side: "Write a comment" opens
 * the comment box under the buttons, "Ask a question" goes to the talk's
 * questions. The box stays closed until asked for, so the page stays short.
 */
export function CommentComposer({
  defaultOpen,
  askHref,
  children,
}: {
  /** Open on arrival, for example after a problem with the last post. */
  defaultOpen: boolean;
  /** The talk's questions page, when questions are open in the portal. */
  askHref?: string | null;
  /** The comment form (or the "choose your name" note). */
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panel = useRef<HTMLDivElement>(null);
  const opened = useRef(defaultOpen);

  useEffect(() => {
    // Only when opened by a tap: put the cursor straight in the box.
    if (open && !opened.current) panel.current?.querySelector('textarea')?.focus();
    opened.current = open;
  }, [open]);

  return (
    <div className="mt-3 space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="comment-panel"
          onClick={() => setOpen((v) => !v)}
          className={buttonClass(open ? 'secondary' : 'primary', 'md')}
        >
          {open ? 'Close' : 'Write a comment'}
        </button>
        {askHref ? (
          <Link href={askHref} className={buttonClass('secondary', 'md')}>
            Ask a question
          </Link>
        ) : null}
      </div>
      <div id="comment-panel" ref={panel} hidden={!open}>
        {children}
      </div>
    </div>
  );
}
