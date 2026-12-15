import { describe, expect, it } from 'vitest';

import { buildEventNumbers, clampNumbersStep, type NumbersInput } from './numbers';

// Kuala Lumpur is UTC+8: 01:30Z is 9:30am local.
const base: NumbersInput = {
  timezone: 'Asia/Kuala_Lumpur',
  days: [
    { id: 'd1', label: 'Day 1', date: '2026-12-14' },
    { id: 'd2', label: 'Day 2', date: '2026-12-15' },
  ],
  photos: [
    { id: 'p1', caption: 'Team', createdAt: '2026-12-14T01:30:00Z' },
    { id: 'p2', caption: 'Stage', createdAt: '2026-12-15T13:10:00Z', by: 'Aina' },
  ],
  photoLikes: [
    { photoId: 'p2', at: '2026-12-15T13:20:00Z' },
    { photoId: 'p2', at: '2026-12-15T13:25:00Z' },
    { photoId: 'p1', at: '2026-12-14T01:40:00Z' },
  ],
  comments: [
    { createdAt: '2026-12-14T02:00:00Z', onPhoto: false },
    { createdAt: '2026-12-15T13:30:00Z', onPhoto: true },
  ],
  commentLikes: [{ at: '2026-12-14T02:00:00Z' }],
  feedback: [{ at: '2026-12-15T13:40:00Z' }],
  pollVotes: [{ at: '2026-12-13T05:00:00Z' }],
  totalPoints: 120,
  people: 5,
};

describe('buildEventNumbers', () => {
  it('counts each kind of engagement', () => {
    const n = buildEventNumbers(base);
    const tile = (k: string) => n.tiles.find((t) => t.key === k)?.value;
    expect(tile('photos')).toBe(2);
    expect(tile('photoLikes')).toBe(3);
    expect(tile('comments')).toBe(1);
    expect(tile('photoComments')).toBe(1);
    expect(tile('polls')).toBe(1);
    expect(tile('people')).toBe(5);
    expect(n.points).toEqual({ total: 120, perPerson: 24 });
    expect(n.total).toBe(10);
  });

  it('splits by day and hour, leaving out days outside the event', () => {
    const n = buildEventNumbers(base);
    expect(n.pulse.map((d) => d.total)).toEqual([4, 5]);
  });

  it('splits each tile by day', () => {
    const n = buildEventNumbers(base);
    expect(n.tiles.find((t) => t.key === 'photoLikes')?.byDay).toEqual([1, 2]);
    expect(n.tiles.find((t) => t.key === 'people')?.byDay).toBeUndefined();
  });

  it('puts the tiles in the presenting order', () => {
    expect(buildEventNumbers(base).tiles.map((t) => t.key)).toEqual([
      'comments',
      'commentLikes',
      'feedback',
      'polls',
      'photos',
      'photoComments',
      'photoLikes',
      'people',
    ]);
  });

  it('has no average when nobody took part', () => {
    expect(buildEventNumbers({ ...base, people: 0 }).points.perPerson).toBe(0);
  });
});

describe('clampNumbersStep', () => {
  it('keeps the step in range', () => {
    expect(clampNumbersStep('2')).toBe(2);
    expect(clampNumbersStep('99')).toBe(2);
    expect(clampNumbersStep(null)).toBe(0);
    expect(clampNumbersStep('x')).toBe(0);
  });
});
