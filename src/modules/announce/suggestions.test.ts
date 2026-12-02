import { describe, expect, it } from 'vitest';

import type { EventConfig } from '@/lib/event-schema';

import { suggestedMessages, suggestionDay } from './suggestions';

const session = (over: Partial<EventConfig['days'][number]['sessions'][number]>) =>
  ({
    id: 's',
    start: '09:00',
    end: '10:00',
    title: 'Talk',
    room: '',
    type: 'talk',
    hidden: false,
    ...over,
  }) as EventConfig['days'][number]['sessions'][number];

const config = {
  features: { schedule: true, photoWall: true, polls: true, leaderboard: true, feedback: true },
  days: [
    {
      id: 'day-1',
      date: '2026-12-14',
      sessions: [
        session({ id: 'a' }),
        session({ id: 'l', type: 'meal', title: 'Lunch', start: '12:30' }),
        session({
          id: 'd',
          type: 'meal',
          title: 'Group dinner',
          start: '19:00',
          room: 'Banquet Hall',
        }),
      ],
    },
    { id: 'day-2', date: '2026-12-15', sessions: [session({ id: 'b' })] },
  ],
} as unknown as EventConfig;

describe('suggestedMessages', () => {
  it('uses the day’s agenda for dinner and lunch, and the early cut-off', () => {
    const list = suggestedMessages(config, { date: '2026-12-14', minutes: 600 }, '09:00', false);
    const texts = list.map((s) => s.text);
    expect(texts).toContain(
      'Good morning! Check in at the desk or kiosk before 9:00 am for extra points.',
    );
    expect(texts).toContain('Dinner starts at 7:00 pm in the Banquet Hall.');
    expect(list.find((s) => s.href === '/photos')?.when).toBe('Lunch, 12:30 pm');
    // Not the last day: no thank you yet.
    expect(list.some((s) => s.href === '/feedback/event')).toBe(false);
  });

  it('promises no extra points without a cut-off, and thanks people on the last day', () => {
    const list = suggestedMessages(config, { date: '2026-12-15', minutes: 600 }, null, true);
    expect(list[0]?.text).toBe('Good morning! Check in at the desk or kiosk as you arrive.');
    expect(list.some((s) => s.text.startsWith('Dinner'))).toBe(false);
    expect(list.find((s) => s.when === 'Last day')?.href).toBe('/feedback/event');
    // Phones already get these alerts by themselves: banner only.
    expect(list.find((s) => s.href === '/poll')?.push).toBe(false);
    expect(list.find((s) => s.text.startsWith('How was'))?.push).toBe(false);
  });

  it('points "After a talk" at the form of the talk on now', () => {
    const rated = {
      ...config,
      days: [
        {
          ...config.days[0]!,
          sessions: [
            session({ id: 'a', feedbackEnabled: true, title: 'Keynote' }),
            session({ id: 'b', start: '10:00', feedbackEnabled: true }),
          ],
        },
      ],
    } as EventConfig;
    const after = suggestedMessages(rated, { date: '2026-12-14', minutes: 590 }, null, false).find(
      (s) => s.text.startsWith('How was'),
    );
    expect(after?.href).toBe('/feedback/a');
    expect(after?.hrefLabel).toBe('Feedback: Keynote');
    expect(after?.push).toBe(true);
  });

  it('picks the first day before the event and the last day after it', () => {
    expect(suggestionDay(config, '2026-12-01').id).toBe('day-1');
    expect(suggestionDay(config, '2027-01-01').id).toBe('day-2');
  });
});
