import { describe, expect, it } from 'vitest';

import { duePolls, parseOpenAt, POLL_OPEN_PREFIX, scheduledPolls } from './poll-schedule';

// Treat local times as UTC in the tests: the time zone is not what is tested here.
const toInstant = (local: string) => new Date(`${local}:00Z`);

describe('scheduled polls', () => {
  it('reads only well formed times', () => {
    expect(parseOpenAt('2026-12-15T14:30')).toBe('2026-12-15T14:30');
    expect(parseOpenAt('2026-12-15T14:30:59')).toBe('2026-12-15T14:30');
    expect(parseOpenAt('tomorrow')).toBeNull();
    expect(parseOpenAt('2026-12-15T25:00')).toBeNull();
  });

  it('finds the scheduled polls among other settings', () => {
    const map = scheduledPolls([
      { key: `${POLL_OPEN_PREFIX}a`, value: '2026-12-15T14:30' },
      { key: `${POLL_OPEN_PREFIX}b`, value: 'nonsense' },
      { key: 'bigscreen.view', value: 'poll' },
    ]);
    expect([...map.entries()]).toEqual([['a', '2026-12-15T14:30']]);
  });

  it('opens what is due, earliest first, and nothing early', () => {
    const map = new Map([
      ['late', '2026-12-15T15:00'],
      ['b', '2026-12-15T14:30'],
      ['a', '2026-12-15T14:00'],
    ]);
    expect(duePolls(map, new Date('2026-12-15T14:30:00Z'), toInstant)).toEqual(['a', 'b']);
    expect(duePolls(map, new Date('2026-12-15T13:59:00Z'), toInstant)).toEqual([]);
  });
});
