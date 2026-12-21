import { describe, expect, it } from 'vitest';

import {
  encodeFaces,
  isDescriptor,
  matchPhotos,
  parseFaces,
  shrinkRgb,
  type Descriptor,
} from './logic';

const face = (seed: number): Descriptor =>
  Array.from({ length: 128 }, (_, i) => Math.sin(seed * 31 + i) * 0.1);
const near = (d: Descriptor, by: number): Descriptor => d.map((n, i) => n + (i === 0 ? by : 0));

describe('face search', () => {
  it('only accepts 128 finite numbers', () => {
    expect(isDescriptor(face(1))).toBe(true);
    expect(isDescriptor(face(1).slice(1))).toBe(false);
    expect(isDescriptor([...face(1).slice(1), Number.NaN])).toBe(false);
    expect(isDescriptor('x')).toBe(false);
  });

  it('stores faces compactly and reads them back', () => {
    const stored = encodeFaces([face(1), face(2)]);
    const back = parseFaces(stored);
    expect(back).toHaveLength(2);
    expect(Math.abs(back[0]![5]! - face(1)[5]!)).toBeLessThan(1e-4);
    expect(parseFaces('not json')).toEqual([]);
    expect(parseFaces(null)).toEqual([]);
  });

  it('finds the photos with the same face, closest first, each photo once', () => {
    const me = face(7);
    const matches = matchPhotos(me, [
      ['a', [face(1), near(me, 0.3)]],
      ['b', [near(me, 0.1), near(me, 0.2)]],
      ['c', [face(2)]],
      ['d', [near(me, 0.45)]],
      ['e', [near(me, 0.55)]],
    ]);
    expect(matches.map((m) => m.photoId)).toEqual(['b', 'a', 'd']);
    expect(matches.map((m) => m.sure)).toEqual([true, true, false]);
  });

  it('finds nothing in an empty index', () => {
    expect(matchPhotos(face(1), [])).toEqual([]);
  });

  it('shrinks a big picture by averaging, and leaves a small one alone', () => {
    // 4 x 2 pixels: left half black, right half white.
    const rgb = new Uint8Array(4 * 2 * 3);
    for (let y = 0; y < 2; y++)
      for (let x = 2; x < 4; x++) rgb.fill(255, (y * 4 + x) * 3, (y * 4 + x) * 3 + 3);
    const small = shrinkRgb(rgb, 4, 2, 2);
    expect([small.width, small.height]).toEqual([2, 1]);
    expect([...small.rgb]).toEqual([0, 0, 0, 255, 255, 255]);
    expect(shrinkRgb(rgb, 4, 2, 10).rgb).toBe(rgb);
  });
});
