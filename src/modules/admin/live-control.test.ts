import { describe, expect, it } from 'vitest';

import type { ResolvedSession } from '@/modules/schedule/logic';

import { liveChoices } from './live-control';

const s = (id: string, start: number, end: number, extra: Partial<ResolvedSession> = {}) =>
  ({
    id,
    title: id,
    date: '2026-12-14',
    startMinutes: start,
    endMinutes: end,
    hidden: false,
    ...extra,
  }) as ResolvedSession;

const sessions = [
  s('welcome', 600, 660),
  s('talk', 660, 690),
  s('secret', 660, 700, { hidden: true }),
  s('lunch', 720, 780),
  s('tomorrow', 600, 660, { date: '2026-12-15' }),
];
const at = (minutes: number) => ({ date: '2026-12-14', minutes, isOverride: false });

describe('liveChoices', () => {
  it('follows the printed times when nothing is put on by hand', () => {
    const c = liveChoices(sessions, at(670), null);
    expect(c.today.map((x) => x.id)).toEqual(['welcome', 'talk', 'lunch']);
    expect(c.current?.id).toBe('talk');
    expect(c.byClock?.id).toBe('talk');
    expect(c.previous?.id).toBe('welcome');
    expect(c.next?.id).toBe('lunch');
  });

  it('keeps the session put on by hand, and still says what the clock suggests', () => {
    const c = liveChoices(sessions, at(700), 'welcome');
    expect(c.current?.id).toBe('welcome');
    expect(c.next?.id).toBe('talk');
    expect(c.byClock).toBeNull();
    expect(c.byClockNext?.id).toBe('lunch');
  });

  it('offers the first session as Next before the day starts', () => {
    const c = liveChoices(sessions, at(500), null);
    expect(c.current).toBeNull();
    expect(c.next?.id).toBe('welcome');
    expect(c.previous).toBeNull();
  });

  it('ignores a pin for a session that is not on today', () => {
    expect(liveChoices(sessions, at(670), 'tomorrow').current?.id).toBe('talk');
  });
});
