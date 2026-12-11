/**
 * "Starting in 10 minutes": an automatic announcement before each talk, so
 * people head back to the hall and the talk can start on time. Breaks,
 * meals, activities and logistics get none. Pure functions; the sending is
 * in nudges.ts. See talk-soon.test.ts.
 */
import type { SessionType } from '@/lib/event-schema';

export const TALK_SOON_KEYS = {
  /** 'off' turns it off. Anything else, including nothing saved, means on. */
  enabled: 'announce.talkSoon',
  sentFor: (sessionId: string) => `announce.talkSoon.sent.${sessionId}`,
} as const;

/** How long before a talk the announcement goes out. */
export const TALK_SOON_MINUTES = 10;
/**
 * Too close to the start to be worth sending: if the scheduler was down
 * until then, people are better told nothing than told late.
 */
const TOO_LATE_MINUTES = 3;

/** The session types that count as a talk. */
const TALK_TYPES: ReadonlySet<SessionType> = new Set(['talk', 'panel', 'breakout']);

export function isTalk(type: SessionType): boolean {
  return TALK_TYPES.has(type);
}

export function talkSoonOn(raw: string | null): boolean {
  return raw !== 'off';
}

type Sess = {
  id: string;
  type: SessionType;
  start: string;
  end: string;
  hidden?: boolean;
};

/**
 * Today's talks, each with whether people are out of the hall before it:
 * the start of the day, or after a break, a meal or an activity. Parallel
 * breakouts that start together count once, by their first session.
 */
export function talksOfDay<S extends Sess>(
  sessions: S[],
  toMinutes: (clock: string) => number,
): { session: S; afterBreak: boolean }[] {
  const shown = sessions
    .filter((s) => !s.hidden)
    .sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
  const seenStarts = new Set<number>();
  const out: { session: S; afterBreak: boolean }[] = [];
  for (const s of shown) {
    if (!isTalk(s.type)) continue;
    const start = toMinutes(s.start);
    if (seenStarts.has(start)) continue;
    seenStarts.add(start);
    // Anything still running when this one starts, or ending right as it does.
    const before = shown.filter(
      (o) => o !== s && toMinutes(o.start) < start && toMinutes(o.end) >= start,
    );
    const afterBreak = before.length === 0 || before.every((o) => !isTalk(o.type));
    out.push({ session: s, afterBreak });
  }
  return out;
}

/** The talks whose announcement is due now and has not gone out. */
export function dueTalkSoon<S extends Sess>(
  sessions: S[],
  nowMinutes: number,
  alreadySent: (sessionId: string) => boolean,
  toMinutes: (clock: string) => number,
): { session: S; afterBreak: boolean }[] {
  return talksOfDay(sessions, toMinutes).filter(({ session }) => {
    const until = toMinutes(session.start) - nowMinutes;
    return until <= TALK_SOON_MINUTES && until >= TOO_LATE_MINUTES && !alreadySent(session.id);
  });
}

/** The words on the banner and the notification. */
export function talkSoonText(session: { title: string; room: string }): string {
  const where = session.room.trim() ? ` in ${session.room.trim()}` : '';
  return `Starting in ${TALK_SOON_MINUTES} minutes${where}: ${session.title}. Please take your seats.`;
}
