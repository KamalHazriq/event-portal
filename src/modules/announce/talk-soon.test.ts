import { describe, expect, it } from 'vitest';

import { toMinutes } from '@/lib/time';

import { dueTalkSoon, talkSoonOn, talkSoonText, talksOfDay } from './talk-soon';

type T = 'talk' | 'panel' | 'breakout' | 'activity' | 'break' | 'meal' | 'logistics';
const s = (id: string, type: T, start: string, end: string, hidden = false) => ({
  id,
  type,
  start,
  end,
  hidden,
  title: id,
  room: '',
});

const day = [
  s('reg', 'logistics', '08:00', '09:00'),
  s('keynote', 'talk', '09:00', '09:45'),
  s('panel', 'panel', '09:45', '10:30'),
  s('tea', 'break', '10:30', '11:00'),
  s('b1', 'breakout', '11:00', '12:00'),
  s('b2', 'breakout', '11:00', '12:00'),
  s('lunch', 'meal', '12:00', '13:00'),
  s('zumba', 'activity', '13:00', '13:30'),
  s('secret', 'talk', '14:00', '14:30', true),
];

describe('talksOfDay', () => {
  it('lists talks only, parallel breakouts once, hidden ones never', () => {
    expect(talksOfDay(day, toMinutes).map((t) => t.session.id)).toEqual(['keynote', 'panel', 'b1']);
  });

  it('knows when people are out of the hall', () => {
    const after = Object.fromEntries(
      talksOfDay(day, toMinutes).map((t) => [t.session.id, t.afterBreak]),
    );
    // After registration, after the tea break: out. Straight after a keynote: in.
    expect(after).toEqual({ keynote: true, panel: false, b1: true });
  });
});

describe('dueTalkSoon', () => {
  const none = () => false;
  it('is due from 10 minutes before until 3 minutes before', () => {
    expect(dueTalkSoon(day, toMinutes('10:49'), none, toMinutes)).toEqual([]);
    expect(dueTalkSoon(day, toMinutes('10:50'), none, toMinutes).map((t) => t.session.id)).toEqual([
      'b1',
    ]);
    expect(dueTalkSoon(day, toMinutes('10:57'), none, toMinutes)).toHaveLength(1);
    expect(dueTalkSoon(day, toMinutes('10:58'), none, toMinutes)).toEqual([]);
  });

  it('never for a meal or a break, and not twice', () => {
    expect(dueTalkSoon(day, toMinutes('11:52'), none, toMinutes)).toEqual([]);
    expect(dueTalkSoon(day, toMinutes('12:52'), none, toMinutes)).toEqual([]);
    expect(dueTalkSoon(day, toMinutes('10:52'), (id) => id === 'b1', toMinutes)).toEqual([]);
  });
});

describe('talkSoonOn and talkSoonText', () => {
  it('is on unless turned off', () => {
    expect(talkSoonOn(null)).toBe(true);
    expect(talkSoonOn('on')).toBe(true);
    expect(talkSoonOn('off')).toBe(false);
  });

  it('names the room when there is one', () => {
    expect(talkSoonText({ title: 'Grid of the future', room: 'Grand Ballroom' })).toBe(
      'Starting in 10 minutes in Grand Ballroom: Grid of the future. Please take your seats.',
    );
    expect(talkSoonText({ title: 'Grid', room: ' ' })).toBe(
      'Starting in 10 minutes: Grid. Please take your seats.',
    );
  });
});
