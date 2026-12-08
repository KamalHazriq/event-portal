import type { SessionType } from '@/lib/event-schema';

import { sessionTypeLabel } from '../logic';

/**
 * Each kind of session has its own colour (the same as the card's edge in the
 * agenda), so a talk, a panel and lunch are told apart at a glance. Always
 * with the word too, never colour alone.
 */
export function TypeBadge({ type }: { type: SessionType }) {
  return (
    <span
      className={`type-badge type-${type} inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold`}
    >
      {sessionTypeLabel(type)}
    </span>
  );
}
