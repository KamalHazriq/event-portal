import { describe, expect, it } from 'vitest';

import {
  parseFrozenLikes,
  parseIdList,
  photosToPreload,
  resolveLeadersTitle,
  resolveTopScope,
  serialiseLikes,
  newPhotoMs,
  checkUpload,
  fitWithin,
  jpegSize,
  PHOTO_LIMITS,
  uploadMessage,
  zipName,
  wallPage,
  gridShape,
  photoDayOf,
  photoDayOptions,
  resolvePhotoDay,
  zipParts,
  resolveZipPart,
  resolveTopCount,
  photoNamesShown,
} from './logic';

/** The smallest valid looking JPEG header: SOI, an APP0, then a baseline SOF0. */
function fakeJpeg(width: number, height: number, padTo = 0): Uint8Array {
  const app0 = [0xff, 0xe0, 0x00, 0x10, ...new Array(14).fill(0)];
  const sof0 = [
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    0x03,
    ...new Array(9).fill(0),
  ];
  const bytes = [0xff, 0xd8, ...app0, ...sof0, 0xff, 0xd9];
  while (bytes.length < padTo) bytes.push(0);
  return new Uint8Array(bytes);
}

describe('reading a JPEG header', () => {
  it('finds the size', () => {
    expect(jpegSize(fakeJpeg(1600, 1200))).toEqual({ width: 1600, height: 1200 });
  });

  it('refuses things that are not JPEGs', () => {
    expect(jpegSize(new TextEncoder().encode('<svg onload=alert(1)>'))).toBeNull();
    expect(jpegSize(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
    expect(jpegSize(new Uint8Array([0xff, 0xd8, 0xff]))).toBeNull();
  });

  it('refuses a JPEG start with garbage after it', () => {
    expect(jpegSize(new Uint8Array([0xff, 0xd8, 0x00, 0x00, 1, 2, 3, 4, 5, 6, 7, 8]))).toBeNull();
  });
});

describe('checking an upload', () => {
  const thumb = fakeJpeg(480, 360);

  it('accepts a shrunk photo', () => {
    expect(checkUpload({ image: fakeJpeg(1600, 1200), thumbnail: thumb })).toEqual({
      ok: true,
      width: 1600,
      height: 1200,
    });
  });

  it('has no limit per phone', () => {
    expect(checkUpload({ image: fakeJpeg(1600, 1200), thumbnail: thumb }).ok).toBe(true);
  });

  it('refuses a photo that was not shrunk, or is too heavy', () => {
    expect(checkUpload({ image: fakeJpeg(4000, 3000), thumbnail: thumb })).toEqual({
      ok: false,
      problem: 'too-big',
    });
    const heavy = fakeJpeg(1600, 1200, PHOTO_LIMITS.maxImageBytes + 1);
    expect(checkUpload({ image: heavy, thumbnail: thumb })).toEqual({
      ok: false,
      problem: 'too-big',
    });
  });

  it('refuses a file pretending to be a photo', () => {
    const fake = new TextEncoder().encode('<html>not a photo</html>');
    expect(checkUpload({ image: fake, thumbnail: thumb })).toEqual({
      ok: false,
      problem: 'not-a-photo',
    });
  });

  it('explains every refusal in plain words', () => {
    for (const p of [
      'not-a-photo',
      'too-big',
      'too-many',
      'switched-off',
      'rate-limited',
      'failed',
    ] as const) {
      expect(uploadMessage(p).length).toBeGreaterThan(10);
    }
  });
});

describe('sizes and names', () => {
  it('fits the longest side and never enlarges', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });

  it('numbers the zip files', () => {
    expect([zipName(0), zipName(41)]).toEqual(['photo-001.jpg', 'photo-042.jpg']);
  });
});

describe('the wall settings', () => {
  it('asks for approval unless switched off', async () => {
    const { moderationOn } = await import('./logic');
    expect(moderationOn(null)).toBe(true);
    expect(moderationOn('on')).toBe(true);
    expect(moderationOn('off')).toBe(false);
  });

  it('falls back to the slideshow for an unknown layout', async () => {
    const { resolvePhotoLayout } = await import('./logic');
    expect(resolvePhotoLayout('grid')).toBe('grid');
    expect(resolvePhotoLayout('mosaic')).toBe('mosaic');
    expect(resolvePhotoLayout('nonsense')).toBe('slideshow');
    expect(resolvePhotoLayout(null)).toBe('slideshow');
  });
});

describe('gridShape', () => {
  it('fills the screen with however many photos there are', () => {
    expect(gridShape(1)).toEqual({ columns: 1, rows: 1 });
    expect(gridShape(2)).toEqual({ columns: 2, rows: 1 });
    expect(gridShape(3)).toEqual({ columns: 2, rows: 2 });
    expect(gridShape(6)).toEqual({ columns: 3, rows: 2 });
    expect(gridShape(9)).toEqual({ columns: 3, rows: 3 });
    expect(gridShape(12)).toEqual({ columns: 4, rows: 3 });
    expect(gridShape(40)).toEqual({ columns: 4, rows: 3 });
  });
});

describe('wallPage', () => {
  const items = Array.from({ length: 25 }, (_, i) => i);
  it('shows every photo in turn, a page at a time, and starts again', () => {
    expect(wallPage(items, 12, 0)).toEqual({ items: items.slice(0, 12), page: 0, pages: 3 });
    expect(wallPage(items, 12, 1).items).toEqual(items.slice(12, 24));
    expect(wallPage(items, 12, 2).items).toEqual([24]);
    expect(wallPage(items, 12, 3).page).toBe(0);
  });
  it('is one page when they all fit', () => {
    expect(wallPage([1, 2, 3], 12, 7)).toEqual({ items: [1, 2, 3], page: 0, pages: 1 });
    expect(wallPage([], 12, 0)).toEqual({ items: [], page: 0, pages: 1 });
  });
});

describe('photo days', () => {
  const days = [
    { id: 'day-1', date: '2026-12-14', label: 'Day 1' },
    { id: 'day-2', date: '2026-12-15', label: 'Day 2' },
    { id: 'day-3', date: '2026-12-16', label: 'Day 3' },
  ];
  it('files a photo under the day it was sent, with Day 0 before the event', () => {
    expect(photoDayOf('2026-12-13', days)).toBe('day-0');
    expect(photoDayOf('2026-12-14', days)).toBe('day-1');
    expect(photoDayOf('2026-12-16', days)).toBe('day-3');
    expect(photoDayOf('2026-12-18', days)).toBe('day-3');
  });
  it('offers all days, Day 0 and each day, and reads only known choices', () => {
    expect(photoDayOptions(days).map((o) => o.id)).toEqual([
      'all',
      'day-0',
      'day-1',
      'day-2',
      'day-3',
    ]);
    expect(resolvePhotoDay('day-0', days)).toBe('day-0');
    expect(resolvePhotoDay('day-2', days)).toBe('day-2');
    expect(resolvePhotoDay('nonsense', days)).toBe('all');
    expect(resolvePhotoDay(null, days)).toBe('all');
  });
});

describe('newPhotoMs', () => {
  it('gives a lone photo six seconds and moves a burst along faster', () => {
    expect(newPhotoMs(0)).toBe(6_000);
    expect(newPhotoMs(2)).toBe(4_000);
    expect(newPhotoMs(10)).toBe(2_500);
  });
});

describe('zipParts', () => {
  it('splits into parts of 8 only when one zip is too big', () => {
    expect(zipParts(8)).toEqual([]);
    expect(zipParts(20)).toEqual([
      { part: 1, from: 1, to: 8 },
      { part: 2, from: 9, to: 16 },
      { part: 3, from: 17, to: 20 },
    ]);
  });
  it('reads ?part= as a whole number from 1, else every photo', () => {
    expect(resolveZipPart('2')).toBe(2);
    expect(resolveZipPart('0')).toBeNull();
    expect(resolveZipPart('x')).toBeNull();
    expect(resolveZipPart(null)).toBeNull();
  });
});

describe('topPhotos', () => {
  it('picks the most liked, skipping photos nobody liked', async () => {
    const { topPhotos } = await import('./logic');
    // Newest first, as the wall lists them: on a tie the earlier photo (later in the list) wins.
    const list = [
      { id: 'new', likes: 4 },
      { id: 'a', likes: 9 },
      { id: 'b', likes: 0 },
      { id: 'old', likes: 4 },
      { id: 'c', likes: 6 },
    ];
    expect(topPhotos(list).map((p) => p.id)).toEqual(['a', 'c', 'old']);
    expect(topPhotos([{ id: 'x', likes: 0 }])).toEqual([]);
  });
});

describe('photoNamesShown', () => {
  it('is off unless Stage control turned it on', () => {
    expect(photoNamesShown(null)).toBe(false);
    expect(photoNamesShown('off')).toBe(false);
    expect(photoNamesShown('on')).toBe(true);
  });
});

describe('resolveTopCount', () => {
  it('takes 3, 5 or 10, else 3', () => {
    expect(resolveTopCount('5')).toBe(5);
    expect(resolveTopCount('10')).toBe(10);
    expect(resolveTopCount('7')).toBe(3);
    expect(resolveTopCount(null)).toBe(3);
  });
});

describe('leaders and frozen likes', () => {
  it('reads the scope, defaulting to everyone', () => {
    expect(resolveTopScope('leaders')).toBe('leaders');
    expect(resolveTopScope('all')).toBe('all');
    expect(resolveTopScope(null)).toBe('all');
    expect(resolveTopScope('nonsense')).toBe('all');
  });

  it('uses a default title when none was typed', () => {
    expect(resolveLeadersTitle(null)).toBe('Our Leaders');
    expect(resolveLeadersTitle('  ')).toBe('Our Leaders');
    expect(resolveLeadersTitle(' HODs ')).toBe('HODs');
  });

  it('reads a stored id list safely', () => {
    expect(parseIdList('["a","b","a",3,""]')).toEqual(['a', 'b']);
    expect(parseIdList('{"a":1}')).toEqual([]);
    expect(parseIdList('not json')).toEqual([]);
    expect(parseIdList(null)).toEqual([]);
  });

  it('keeps frozen like counts through a save and read', () => {
    const counts = new Map([
      ['p1', 4],
      ['p2', 0],
      ['p3', 12],
    ]);
    const back = parseFrozenLikes(serialiseLikes(counts));
    expect(back).toEqual(
      new Map([
        ['p1', 4],
        ['p3', 12],
      ]),
    );
    expect(parseFrozenLikes(null)).toBeNull();
    expect(parseFrozenLikes('[1,2]')).toBeNull();
    expect(parseFrozenLikes('broken')).toBeNull();
    // An empty freeze (no likes yet) is still a freeze.
    expect(parseFrozenLikes('{}')).toEqual(new Map());
  });

  it('preloads the top photos of every day and of the leaders, once each', () => {
    const photos = [
      { id: 'a', deviceId: 'd1', day: 'd1' },
      { id: 'b', deviceId: 'd2', day: 'd1' },
      { id: 'c', deviceId: 'lead', day: 'd2' },
      { id: 'd', deviceId: 'd2', day: 'd2' },
      { id: 'e', deviceId: 'lead', day: 'd2' },
    ];
    const counts = new Map([
      ['a', 9],
      ['b', 1],
      ['c', 3],
      ['d', 5],
      // e has no likes, so it is never in a Top list.
    ]);
    const ids = photosToPreload(photos, counts, ['d1', 'd2'], new Set(['lead']), 2);
    // All days top 2: a, d. Day 1: a, b. Day 2: d, c. Leaders: c.
    expect(ids).toEqual(['a', 'd', 'b', 'c']);
    expect(ids).not.toContain('e');
  });
});
