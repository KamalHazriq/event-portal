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
    {
      id: 'c1',
      text: 'Great talk',
      name: 'Ali',
      likes: 4,
      createdAt: '2026-12-14T02:00:00Z',
      onPhoto: false,
      sessionTitle: 'Keynote',
    },
    {
      id: 'c2',
      text: 'Nice',
      name: 'Mei',
      likes: 9,
      createdAt: '2026-12-15T13:30:00Z',
      onPhoto: true,
    },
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
    expect(tile('points')).toBe(120);
    expect(n.total).toBe(10);
  });

  it('splits by day and hour, leaving out days outside the event', () => {
    const n = buildEventNumbers(base);
    expect(n.pulse.map((d) => d.total)).toEqual([4, 5]);
    expect(n.peak).toEqual({ label: 'Day 2, 9pm', count: 5 });
  });

  it('splits each tile by day', () => {
    const n = buildEventNumbers(base);
    expect(n.tiles.find((t) => t.key === 'photoLikes')?.byDay).toEqual([1, 2]);
    expect(n.tiles.find((t) => t.key === 'points')?.byDay).toBeUndefined();
  });

  it('picks the busiest talk and the most liked talk comment', () => {
    const n = buildEventNumbers(base);
    expect(n.topSession).toEqual({ title: 'Keynote', comments: 1 });
    // c2 has more likes but sits under a photo, so the talk comment wins.
    expect(n.topComment).toMatchObject({ text: 'Great talk', likes: 4, sessionTitle: 'Keynote' });
  });

  it('has no highlights when nothing was liked', () => {
    const n = buildEventNumbers({ ...base, photoLikes: [], comments: [] });
    expect(n.topSession).toBeNull();
    expect(n.topComment).toBeNull();
  });
});

describe('clampNumbersStep', () => {
  it('keeps the step in range', () => {
    expect(clampNumbersStep('2')).toBe(2);
    expect(clampNumbersStep('99')).toBe(3);
    expect(clampNumbersStep(null)).toBe(0);
    expect(clampNumbersStep('x')).toBe(0);
  });
});
