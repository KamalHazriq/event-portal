import { describe, expect, it } from 'vitest';

import { FACTS, factFrom, parseFacts, safeFactImage } from './facts';

describe('parseFacts', () => {
  it('uses the built-in list when nothing usable is saved', () => {
    expect(parseFacts(null)).toBeNull();
    expect(parseFacts('')).toBeNull();
    expect(parseFacts('not json')).toBeNull();
    expect(parseFacts('[{"text":"  "}]')).toBeNull();
  });

  it('keeps the words, fills a missing topic, and drops photos from elsewhere', () => {
    const list = parseFacts(
      JSON.stringify([
        { topic: 'Grid', text: 'One', image: '/trivia/grid.webp' },
        { text: 'Two', image: 'https://example.com/x.jpg' },
      ]),
    );
    expect(list).toEqual([
      { topic: 'Grid', text: 'One', image: '/trivia/grid.webp' },
      { topic: 'Did you know', text: 'Two' },
    ]);
  });
});

describe('safeFactImage', () => {
  it('only allows our own photos', () => {
    expect(safeFactImage('/trivia/solar-farm.webp')).toBe('/trivia/solar-farm.webp');
    expect(safeFactImage('/trivia/../secret.webp')).toBeUndefined();
    expect(safeFactImage('javascript:alert(1)')).toBeUndefined();
  });
});

describe('factFrom', () => {
  it('changes every five minutes and stays put in between', () => {
    expect(factFrom(FACTS, '2026-12-14', 600)).toBe(factFrom(FACTS, '2026-12-14', 604));
    expect(factFrom(FACTS, '2026-12-14', 600)).not.toBe(factFrom(FACTS, '2026-12-14', 605));
  });
});
