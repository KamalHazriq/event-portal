import { describe, expect, it } from 'vitest';

import { PHOTOS_PER_DAY } from './logic';
import { pointsTips } from './tips';

const none = { rank: null, toRate: [], photosToday: null, earlyBy: null };

describe('pointsTips', () => {
  it('shows nothing for someone with nothing to do and no points', () => {
    expect(pointsTips(none)).toEqual([]);
  });

  it('only shows what applies, in a fixed order', () => {
    const tips = pointsTips({
      rank: { rank: 12, of: 78, points: 86 },
      toRate: [
        { id: 'd2-breakout-1', title: 'Breakout 1' },
        { id: 'd2-tea', title: 'Tea' },
      ],
      photosToday: 1,
      earlyBy: '9:00 am',
    });
    expect(tips.map((t) => t.key)).toEqual(['early', 'rate', 'photo', 'rank']);
    expect(tips[1]?.text).toBe('2 talks today still to rate, +5 each.');
    expect(tips[1]?.link?.href).toBe('/feedback/d2-breakout-1');
    expect(tips[2]?.text).toContain('3 more count');
    expect(tips[3]?.text).toBe('You are number 12 of 78, with 86 points.');
  });

  it('drops the photo tip once today’s photos all count', () => {
    expect(pointsTips({ ...none, photosToday: PHOTOS_PER_DAY })).toEqual([]);
  });

  it('says "talk" for one', () => {
    expect(pointsTips({ ...none, toRate: [{ id: 'x', title: 'X' }] })[0]?.text).toMatch(
      /^1 talk today/,
    );
  });
});
