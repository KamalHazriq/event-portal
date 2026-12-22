import { describe, expect, it } from 'vitest';

import {
  alignFace,
  distance,
  encodeFaces,
  FACE_LAYOUT,
  FACE_SIZE,
  fivePoints,
  isDescriptor,
  matchPhotos,
  normalise,
  parseFaces,
  shrinkRgb,
  similarity,
  type Descriptor,
} from './logic';

const face = (seed: number): Descriptor =>
  normalise(Array.from({ length: 512 }, (_, i) => Math.sin(seed * 31 + i * (seed + 1))));
/** A face whose distance from `d` is exactly `by` (1 minus the cosine). */
const near = (d: Descriptor, by: number): Descriptor => {
  // Turn d towards a face at right angles to it.
  const other = face(99);
  const dot = other.reduce((s, n, i) => s + n * d[i]!, 0);
  const side = normalise(other.map((n, i) => n - dot * d[i]!));
  const cos = 1 - by;
  const sin = Math.sqrt(1 - cos * cos);
  return d.map((n, i) => n * cos + side[i]! * sin);
};

describe('face search', () => {
  it('only accepts 512 finite numbers', () => {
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
    expect(distance(back[0]!, face(1))).toBeLessThan(1e-4);
    expect(parseFaces('not json')).toEqual([]);
    expect(parseFaces(null)).toEqual([]);
  });

  it('finds the photos with the same face, closest first, each photo once', () => {
    const me = face(7);
    const matches = matchPhotos(me, [
      ['a', [face(1), near(me, 0.4)]],
      ['b', [near(me, 0.1), near(me, 0.2)]],
      ['c', [face(2)]],
      ['d', [near(me, 0.65)]],
      ['e', [near(me, 0.75)]],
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

  it('measures faces by angle, not length', () => {
    const a = face(3);
    expect(
      distance(
        a,
        a.map((n) => n * 5),
      ),
    ).toBeCloseTo(0, 6);
    expect(
      distance(
        a,
        a.map((n) => -n),
      ),
    ).toBeCloseTo(2, 6);
    expect(distance(a, near(a, 0.3))).toBeCloseTo(0.3, 6);
  });

  it('finds the turn and scale that lines up the face points', () => {
    // The layout turned 90 degrees, doubled and moved: the way back is found.
    const moved = FACE_LAYOUT.map((p) => ({ x: -2 * p.y + 300, y: 2 * p.x + 50 }));
    const [a, b, tx, ty] = similarity(moved, FACE_LAYOUT);
    for (let i = 0; i < moved.length; i++) {
      const p = moved[i]!;
      expect(a * p.x - b * p.y + tx).toBeCloseTo(FACE_LAYOUT[i]!.x, 6);
      expect(b * p.x + a * p.y + ty).toBeCloseTo(FACE_LAYOUT[i]!.y, 6);
    }
  });

  it('takes the five points from the 68 landmarks', () => {
    const marks = Array.from({ length: 68 }, (_, i) => ({ x: i, y: i * 2 }));
    const [left, right, nose, mouthL, mouthR] = fivePoints(marks);
    expect(left).toEqual({ x: 38.5, y: 77 });
    expect(right).toEqual({ x: 44.5, y: 89 });
    expect([nose, mouthL, mouthR]).toEqual([marks[30], marks[48], marks[54]]);
  });

  it('cuts out the face as -1..1 colour planes', () => {
    // A plain red picture, with the face already where the layout wants it.
    const rgb = new Uint8Array(FACE_SIZE * FACE_SIZE * 3);
    for (let i = 0; i < rgb.length; i += 3) rgb[i] = 255;
    const out = alignFace(rgb, FACE_SIZE, FACE_SIZE, FACE_LAYOUT);
    const plane = FACE_SIZE * FACE_SIZE;
    expect(out).toHaveLength(3 * plane);
    expect(out[60 * FACE_SIZE + 50]).toBeCloseTo(1, 5);
    expect(out[plane + 60 * FACE_SIZE + 50]).toBeCloseTo(-1, 5);
  });
});
