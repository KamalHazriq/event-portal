/**
 * What the Live control page offers in manual mode: today's sessions, which
 * one the printed times say should be on, and the ones before and after the
 * session that is on now.
 */
import type { EventNow } from '@/lib/time';
import type { ResolvedSession } from '@/modules/schedule/logic';

export type LiveChoices = {
  /** Today's sessions people can see, in order. */
  today: ResolvedSession[];
  /** On now: the session put on by hand, else what the printed times say. */
  current: ResolvedSession | null;
  /** What the printed times say should be on at the real time, if anything. */
  byClock: ResolvedSession | null;
  /** When nothing is on by the printed times: the next one to start today. */
  byClockNext: ResolvedSession | null;
  previous: ResolvedSession | null;
  next: ResolvedSession | null;
};

export function liveChoices(
  sessions: ResolvedSession[],
  /** The real time, ignoring manual mode and any delay. */
  realNow: EventNow,
  /** The session put on by hand, if manual mode is on. */
  pinnedId: string | null,
): LiveChoices {
  const today = sessions
    .filter((s) => s.date === realNow.date && !s.hidden)
    .sort((a, b) => a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes);
  const byClock =
    today.find((s) => s.startMinutes <= realNow.minutes && realNow.minutes < s.endMinutes) ?? null;
  const byClockNext = byClock
    ? null
    : (today.find((s) => s.startMinutes > realNow.minutes) ?? null);
  const pinned = pinnedId ? (today.find((s) => s.id === pinnedId) ?? null) : null;
  const current = pinned ?? byClock;

  const index = current ? today.indexOf(current) : -1;
  // With nothing on, Next is whatever starts next by the clock (or the first of the day).
  const next =
    index >= 0
      ? (today[index + 1] ?? null)
      : (byClockNext ??
        (realNow.minutes < (today[0]?.startMinutes ?? 0) ? today[0] : null) ??
        null);
  const previous = index > 0 ? (today[index - 1] ?? null) : null;

  return { today, current, byClock, byClockNext, previous, next };
}

/** In manual mode, how many minutes the session has really been on. */
export function minutesOnFor(pinnedAt: number, nowMs: number = Date.now()): number {
  return Math.max(0, Math.floor((nowMs - pinnedAt) / 60_000));
}
