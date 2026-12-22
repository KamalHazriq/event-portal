import { describe, expect, it } from 'vitest';

import { readZip } from '@/lib/xlsx/zip';

import { inBatches, saveWay, zipFiles } from './save-photos';

describe('saving many photos', () => {
  it('splits a list into batches', () => {
    expect(inBatches([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(inBatches([], 2)).toEqual([]);
  });

  it('picks the way that works on each device', () => {
    expect(saveWay('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', 5)).toBe('share');
    expect(saveWay('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('share');
    expect(saveWay('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe('zip');
    expect(saveWay('Mozilla/5.0 (Linux; Android 16; SM-S931B)', 5)).toBe('files');
    // A Windows laptop with a touch screen is still a laptop.
    expect(saveWay('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10)).toBe('zip');
  });

  it('makes a zip that opens, with every file as it was', async () => {
    const blob = zipFiles([
      { name: 'a.jpg', data: new Uint8Array([1, 2, 3]) },
      { name: 'b é.jpg', data: new Uint8Array(1000).fill(7) },
    ]);
    const back = readZip(Buffer.from(await blob.arrayBuffer()));
    expect([...back.keys()]).toEqual(['a.jpg', 'b é.jpg']);
    expect([...back.get('a.jpg')!]).toEqual([1, 2, 3]);
    expect(back.get('b é.jpg')!.length).toBe(1000);
  });
});
