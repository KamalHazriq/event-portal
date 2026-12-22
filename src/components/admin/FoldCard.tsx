import type { ReactNode } from 'react';

import { cardClass } from '../ui/classes';
import { Icon } from '../icons';

/**
 * A card that opens and closes: its name, a line saying what is inside, and
 * an arrow. For things used now and then, so a page starts with what matters.
 *
 * Give `open` when a message or a question inside has to be seen, such as
 * after a form was sent. The id sits on the inside, so a link to it opens the card.
 */
export function FoldCard({
  title,
  note,
  id,
  open = false,
  className = '',
  children,
}: {
  title: ReactNode;
  note?: ReactNode;
  id?: string;
  open?: boolean;
  /** Extra classes for the inside, such as spacing. */
  className?: string;
  children: ReactNode;
}) {
  return (
    <details className={cardClass('p-0')} open={open}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <h2 className="font-bold text-ink">{title}</h2>
          {note ? <span className="block text-sm text-ink-soft">{note}</span> : null}
        </span>
        <Icon
          name="arrow"
          className="size-5 shrink-0 rotate-90 text-ink-soft transition-transform [[open]>summary>&]:-rotate-90"
        />
      </summary>
      <div id={id} className={`scroll-mt-40 border-t border-line p-4 sm:px-5 ${className}`}>
        {children}
      </div>
    </details>
  );
}
