import { describe, expect, it } from 'vitest';

import { buildExtraSheets } from './extra-sheets';

describe('the after-event report sheets', () => {
  it('adds points, final standings, photos and the numbers, and skips empty ones', () => {
    const sheets = buildExtraSheets({
      dayLabels: ['Day 1', 'Day 2'],
      points: [
        {
          rank: 1,
          name: 'Aina',
          department: 'Digital',
          secretariat: false,
          total: 25,
          bonus: 5,
          counts: { checkIn: 2 },
        },
      ],
      finalStandings: { at: '2026-12-16 17:00', rows: [] },
      photoRows: [
        {
          file: 'photo-001.jpg',
          sharedAt: '2026-12-14 10:00',
          day: 'Day 1',
          by: 'Aina',
          caption: 'Hello',
          status: 'approved',
          likes: 3,
          comments: 1,
        },
      ],
      numbers: {
        total: 10,
        people: 4,
        tiles: [{ key: 'photos', label: 'Photos', value: 6, tone: 'photos', byDay: [4, 2] }],
        points: { total: 100, perPerson: 25 },
        pulse: [{ id: 'd1', label: 'Day 1', total: 6, hours: [1, 5] }],
      },
    } as Parameters<typeof buildExtraSheets>[0]);
    const names = sheets.map((s) => s.name);
    expect(names).toEqual(['In numbers', 'Activity per hour', 'Points', 'Photos']);
    const numbers = sheets[0]!.rows;
    expect(numbers[0]).toEqual(['What', 'Total', 'Day 1', 'Day 2']);
    expect(numbers.find((r) => r[0] === 'Photos')).toEqual(['Photos', 6, 4, 2]);
    expect(sheets[1]!.rows[0]?.slice(0, 4)).toEqual(['Day', 'Total', '07:00', '08:00']);
    const points = sheets[2]!.rows;
    expect(points[1]?.slice(0, 5)).toEqual([1, 'Aina', 'Digital', '', 25]);
    expect(points[1]?.at(-1)).toBe(5);
    expect(sheets[3]!.rows[1]).toEqual([
      'photo-001.jpg',
      3,
      1,
      'Hello',
      'Aina',
      'Day 1',
      '2026-12-14 10:00',
      'approved',
    ]);
  });
});

describe('zip order', () => {
  it('numbers approved photos oldest first, the same way every time', async () => {
    const { zipOrder, zipName } = await import('@/modules/photos/logic');
    const photos = [
      { id: 'b', createdAt: '2026-12-15T01:00:00Z', status: 'approved' },
      { id: 'x', createdAt: '2026-12-14T01:00:00Z', status: 'rejected' },
      { id: 'a', createdAt: '2026-12-14T02:00:00Z', status: 'approved' },
    ];
    expect(zipOrder(photos).map((p, i) => `${p.id}:${zipName(i)}`)).toEqual([
      'a:photo-001.jpg',
      'b:photo-002.jpg',
    ]);
  });

  it('lists every like with its time, or says the time was not recorded', () => {
    const sheets = buildExtraSheets({
      likes: [
        {
          at: '2026-12-14 10:05',
          day: 'Day 1',
          kind: 'Photo',
          what: 'photo-001.jpg',
          where: 'Hello',
          by: 'Aina',
          owner: 'Ben',
          commentPostedAt: '',
        },
        {
          at: '',
          day: 'Day 1',
          kind: 'Comment',
          what: 'Great talk',
          where: 'Opening',
          by: 'Ben',
          owner: 'Aina',
          commentPostedAt: '2026-12-14 11:00',
        },
      ],
    });
    expect(sheets.map((s) => s.name)).toEqual(['Likes']);
    const rows = sheets[0]!.rows;
    expect(rows[1]?.slice(0, 3)).toEqual(['2026-12-14 10:05', 'Day 1', 'Photo']);
    expect(rows[2]?.[0]).toBe('Not recorded');
    expect(rows[2]?.at(-1)).toBe('2026-12-14 11:00');
  });
});
