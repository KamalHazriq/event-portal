/**
 * Polls that open by themselves at a set time. Pure, see poll-schedule.test.ts;
 * the sending side is in poll-schedule-server.ts.
 *
 * Each scheduled poll is one setting, "poll.openAt:<poll id>", holding a local
 * time in the event's time zone ("2026-12-15T14:30"). The setting is removed
 * as the poll opens: the server copy whose remove succeeds is the one that
 * opens it, so two copies never both send the alert.
 */

export const POLL_OPEN_PREFIX = 'poll.openAt:';

const LOCAL = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;

/** A "datetime-local" value, or null if it is not one. */
export function parseOpenAt(value: unknown): string | null {
  const text = typeof value === 'string' ? value.trim().slice(0, 16) : '';
  return LOCAL.test(text) ? text : null;
}

/** Scheduled times by poll id, from the settings rows. */
export function scheduledPolls(rows: { key: string; value: string }[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const row of rows) {
    if (!row.key.startsWith(POLL_OPEN_PREFIX)) continue;
    const at = parseOpenAt(row.value);
    if (at) out.set(row.key.slice(POLL_OPEN_PREFIX.length), at);
  }
  return out;
}

/** The polls whose time has come, earliest first. */
export function duePolls(
  schedule: Map<string, string>,
  now: Date,
  toInstant: (local: string) => Date | null,
): string[] {
  return [...schedule.entries()]
    .map(([id, at]) => ({ id, when: toInstant(at)?.getTime() ?? Number.POSITIVE_INFINITY }))
    .filter((p) => p.when <= now.getTime())
    .sort((a, b) => a.when - b.when)
    .map((p) => p.id);
}
