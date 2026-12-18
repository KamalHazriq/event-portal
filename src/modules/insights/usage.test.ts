import { describe, expect, it } from 'vitest';

import type { Attendee } from '@/data/types';
import type { PointKind } from '@/modules/points/logic';

import { rankByRating, usageAtAGlance } from './usage';

const person = (id: string, isSecretariat = false) =>
  ({ id, name: id, department: '', isSecretariat }) as Attendee;

const counts = (part: Partial<Record<PointKind, number>>) =>
  ({
    joined: 0,
    checkIn: 0,
    onTime: 0,
    feedback: 0,
    poll: 0,
    photo: 0,
    question: 0,
    reaction: 0,
    comment: 0,
    photoLike: 0,
    commentLike: 0,
    photoComment: 0,
    ...part,
  }) as Record<PointKind, number>;

describe('usageAtAGlance', () => {
  const usage = usageAtAGlance({
    attendees: [person('a'), person('b'), person('c'), person('s', true)],
    links: [
      { deviceId: 'pa', attendeeId: 'a', linkedAt: '' },
      { deviceId: 'pb', attendeeId: 'b', linkedAt: '' },
      { deviceId: 'ps', attendeeId: 's', linkedAt: '' },
    ],
    counts: new Map([
      ['a', counts({ feedback: 2, photoLike: 1 })],
      ['b', counts({ checkIn: 1 })],
      ['s', counts({ feedback: 4 })],
    ]),
    events: [
      // 14 Dec, 10:00 in Kuala Lumpur.
      { deviceId: 'pa', at: '2026-12-14T02:00:00Z' },
      { deviceId: 'pa', at: '2026-12-14T03:00:00Z' },
      { deviceId: 'ps', at: '2026-12-14T03:00:00Z' },
      // 15 Dec, by name, from a phone that was not linked.
      { deviceId: 'x', attendeeId: 'b', at: '2026-12-15T02:00:00Z' },
    ],
    days: [
      { id: 'd2', label: 'Day 2', date: '2026-12-15' },
      { id: 'd1', label: 'Day 1', date: '2026-12-14' },
    ],
    timezone: 'Asia/Kuala_Lumpur',
  });

  it('counts guests only, leaving out the secretariat', () => {
    expect(usage.guests).toBe(3);
    expect(usage.signedIn).toBe(2);
  });

  it('counts as taking part only things done in the app, not a desk check-in', () => {
    expect(usage.tookPart).toBe(1);
  });

  it('lists the parts used, most used first, without the unused ones', () => {
    expect(usage.features.map((f) => [f.kind, f.people])).toEqual([
      ['checkIn', 1],
      ['feedback', 1],
      ['photoLike', 1],
    ]);
  });

  it('counts each guest once a day, in day order', () => {
    expect(usage.perDay.map((d) => [d.id, d.people])).toEqual([
      ['d1', 1],
      ['d2', 1],
    ]);
  });
});

describe('rankByRating', () => {
  it('puts the best first, sessions with few ratings last, and drops unrated ones', () => {
    const rows = [
      { title: 'A', ratings: 10, average: 4.2 },
      { title: 'B', ratings: 2, average: 5 },
      { title: 'C', ratings: 5, average: 4.8 },
      { title: 'D', ratings: 0, average: null },
      { title: 'E', ratings: 12, average: 4.2 },
    ];
    expect(rankByRating(rows).map((r) => r.title)).toEqual(['C', 'E', 'A', 'B']);
  });
});
