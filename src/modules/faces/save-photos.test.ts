import { describe, expect, it } from 'vitest';

import { readZip } from '@/lib/xlsx/zip';

import { zipFiles } from './save-photos';

describe('saving many photos', () => {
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
