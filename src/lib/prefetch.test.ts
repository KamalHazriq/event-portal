import { describe, expect, it } from 'vitest';

import { prefetchFor } from './prefetch';

describe('prefetchFor', () => {
  it('prefetches only the pages that are the same for everyone', () => {
    expect(prefetchFor('/info')).toBe(true);
    expect(prefetchFor('/speakers#sp-1')).toBe(true);
    expect(prefetchFor('/resources?x=1')).toBe(true);
    for (const personal of ['/', '/agenda', '/leaderboard', '/me', '/photos', '/info/x']) {
      expect(prefetchFor(personal)).toBeUndefined();
    }
  });
});
