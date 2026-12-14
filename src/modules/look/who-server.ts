import { getData } from '@/data';
import type { EventConfig } from '@/lib/event-schema';
import { shortDepartment } from '@/lib/departments';

import { whoIsHere, type WhoIsHere } from './who';

/**
 * Who's here, for Home. The full list is read at most once a minute per
 * server copy: every phone refreshes Home every minute, and the numbers
 * barely move.
 */
const TTL_MS = 60_000;
let cached: {
  at: number;
  key: string;
  value: Promise<WhoIsHere & { arrived: number | null }>;
} | null = null;

export function readWhoIsHere(
  config: EventConfig,
  todayId: string | null,
): Promise<WhoIsHere & { arrived: number | null }> {
  const at = Date.now();
  const key = todayId ?? '';
  if (cached && cached.key === key && at - cached.at < TTL_MS) return cached.value;
  const data = getData();
  const value = Promise.all([
    data.attendees.list(),
    // Everyone checked in on any day so far: their names show green.
    Promise.all(config.days.map((d) => data.checkIns.listByDay(d.id).catch(() => []))),
  ]).then(([people, byDay]) => {
    const arrivedIds = new Set(byDay.flat().map((c) => c.attendee.id));
    const participants = people.filter((p) => !p.isSecretariat);
    // Arrived today counts participants only, to match the participant total.
    const todayIndex = config.days.findIndex((d) => d.id === todayId);
    const todayIds = new Set(
      todayIndex >= 0 ? (byDay[todayIndex] ?? []).map((c) => c.attendee.id) : [],
    );
    return {
      ...whoIsHere(
        participants.map((p) => ({ ...p, checkedIn: arrivedIds.has(p.id) })),
        (d) => shortDepartment(config, d),
      ),
      arrived: todayIndex >= 0 ? participants.filter((p) => todayIds.has(p.id)).length : null,
    };
  });
  // A failed read is not kept, so the next visit tries again.
  value.catch(() => {
    if (cached?.value === value) cached = null;
  });
  cached = { at, key, value };
  return value;
}
