/**
 * How far the event is running behind, in minutes, as this server copy last
 * read it. No imports, so the clock (time.ts) can read it anywhere; the
 * value is kept fresh by schedule-delay.ts on the server. In the browser it
 * is always 0: pages get their times from the server.
 */
type State = {
  minutes: number;
  /** Manual mode: the session the secretariat put on, or null to follow the clock. */
  manual: ManualPin | null;
  checkedAt: number;
  inflight: Promise<void> | null;
};

/**
 * Manual mode on Live control: "this session is on now", whatever the printed
 * times say. The portal's clock is held inside that session until someone
 * picks another one or goes back to the clock.
 */
export type ManualPin = {
  sessionId: string;
  /** The session's day, YYYY-MM-DD. The pin only counts on that day. */
  date: string;
  /** Its printed start and end, as minutes since midnight. */
  start: number;
  end: number;
  /** When it was put on (milliseconds since 1970). */
  at: number;
};

const KEY = Symbol.for('event-portal.schedule-delay');
const store = globalThis as unknown as Record<symbol, State | undefined>;

export function delayState(): State {
  return (store[KEY] ??= { minutes: 0, manual: null, checkedAt: 0, inflight: null });
}

export function scheduleDelayMinutes(): number {
  return delayState().minutes;
}

export const MAX_DELAY_MINUTES = 180;

/**
 * A stored value as whole minutes, between three hours early (negative: the
 * room is ahead of the printed times) and three hours late.
 */
export function parseDelay(raw: string | null | undefined): number {
  const value = Math.round(Number(raw ?? 0));
  if (!Number.isFinite(value)) return 0;
  return Math.max(-MAX_DELAY_MINUTES, Math.min(value, MAX_DELAY_MINUTES));
}

export function manualPin(): ManualPin | null {
  return delayState().manual;
}

/** A stored pin, or null when it is missing or not readable. */
export function parseManualPin(raw: string | null | undefined): ManualPin | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<ManualPin>;
    if (
      typeof v.sessionId === 'string' &&
      typeof v.date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(v.date) &&
      Number.isFinite(v.start) &&
      Number.isFinite(v.end) &&
      Number.isFinite(v.at) &&
      (v.end as number) > (v.start as number)
    ) {
      return v as ManualPin;
    }
  } catch {
    // Not JSON: treat as no pin.
  }
  return null;
}

/**
 * The portal's minute while a session is pinned: it runs on from the
 * session's start as real time passes, but stops at its last minute, so the
 * agenda never moves on by itself.
 */
export function pinnedMinutes(pin: ManualPin, nowMs: number): number {
  const elapsed = Math.floor((nowMs - pin.at) / 60_000);
  return pin.start + Math.max(0, Math.min(elapsed, pin.end - pin.start - 1));
}

/**
 * True while a session put on by hand has run to (or past) its printed end:
 * the clock is held, so a "minutes left" count would be stuck on 1.
 */
export function heldPastEnd(today: string, nowMs: number = Date.now()): boolean {
  const pin = manualPin();
  return (
    pin !== null &&
    pin.date === today &&
    Math.floor((nowMs - pin.at) / 60_000) >= pin.end - pin.start - 1
  );
}
