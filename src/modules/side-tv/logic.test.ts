import { describe, expect, it } from 'vitest';

import { DEFAULT_LOOP, MAX_SECONDS, parseHold, parseLoop, parseMode, sideTvView } from './logic';

describe('the side TV loop', () => {
  it('falls back to the default loop, mostly photos', () => {
    expect(parseLoop(null)).toEqual(DEFAULT_LOOP);
    expect(parseLoop('not json')).toEqual(DEFAULT_LOOP);
    expect(parseLoop('[]')).toEqual(DEFAULT_LOOP);
    expect(DEFAULT_LOOP[0]).toEqual({ view: 'photos', seconds: 60 });
  });

  it('keeps known views once each, with sensible seconds', () => {
    const raw = JSON.stringify([
      { view: 'photos', seconds: 9999 },
      { view: 'lucky-draw', seconds: 10 },
      { view: 'qa', seconds: 2 },
      { view: 'photos', seconds: 30 },
    ]);
    expect(parseLoop(raw)).toEqual([
      { view: 'photos', seconds: MAX_SECONDS },
      { view: 'qa', seconds: 5 },
    ]);
  });

  it('turns by the clock, so every side TV agrees', () => {
    const loop = [
      { view: 'photos' as const, seconds: 60 },
      { view: 'qa' as const, seconds: 15 },
    ];
    const settings = { mode: 'rotate' as const, hold: 'photos' as const, loop };
    expect(sideTvView(settings, 0)).toBe('photos');
    expect(sideTvView(settings, 59_999)).toBe('photos');
    expect(sideTvView(settings, 60_000)).toBe('qa');
    expect(sideTvView(settings, 75_000)).toBe('photos');
  });

  it('holds one view when asked', () => {
    const settings = { mode: 'hold' as const, hold: 'comments' as const, loop: DEFAULT_LOOP };
    expect(sideTvView(settings, 60_000)).toBe('comments');
    expect(parseMode('hold')).toBe('hold');
    expect(parseMode(null)).toBe('rotate');
    expect(parseHold('nonsense')).toBe('photos');
  });
});
