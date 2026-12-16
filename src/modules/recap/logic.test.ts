import { describe, expect, it } from 'vitest';

import { EventConfigSchema } from '@/lib/event-schema';
import { loadFileConfig } from '@/lib/config';
import { buildAgenda } from '@/modules/schedule/logic';

import { latestRecapDay, looksLikeImage, postersOf, recapDays } from './logic';

describe('recap', () => {
  const base = loadFileConfig();
  const config = EventConfigSchema.parse({
    ...base,
    days: base.days.map((day, d) => ({
      ...day,
      sessions: day.sessions.map((s, i) => ({
        ...s,
        posterUrl:
          d === 0 && i === 0
            ? '/files/poster-a'
            : d === 0 && i === 1
              ? '/files/handout-pdf'
              : d === 0 && i === 2
                ? 'https://example.com/b.png'
                : undefined,
        hidden: d === 0 && i === 2 ? true : s.hidden,
      })),
    })),
  });
  const isImage = (url: string) => url === '/files/poster-a' || looksLikeImage(url);

  it('keeps only visible sessions with a picture poster, by day', () => {
    const days = recapDays(buildAgenda(config), isImage);
    expect(days).toHaveLength(1);
    expect(days[0]!.dayId).toBe(config.days[0]!.id);
    expect(days[0]!.sessions.map((s) => s.posters.map((p) => p.url))).toEqual([
      ['/files/poster-a'],
    ]);
  });

  it('lists the main poster, then the named extra ones', () => {
    expect(
      postersOf({
        posterUrl: '/files/a',
        posterLabel: 'Group A: Data for all',
        morePosters: [
          { url: '/files/b', label: 'Group B: Safer apps' },
          { url: '', label: 'skipped' },
        ],
      }),
    ).toEqual([
      { url: '/files/a', label: 'Group A: Data for all' },
      { url: '/files/b', label: 'Group B: Safer apps' },
    ]);
    expect(postersOf({ morePosters: [{ url: '/files/c', label: '' }] })).toEqual([
      { url: '/files/c', label: '' },
    ]);
    expect(postersOf({})).toEqual([]);
  });

  it('shows every picture poster of a session, leaving PDFs out', () => {
    const many = EventConfigSchema.parse({
      ...config,
      days: config.days.map((day, d) => ({
        ...day,
        sessions: day.sessions.map((s, i) =>
          d === 0 && i === 0
            ? {
                ...s,
                morePosters: [
                  { url: 'https://example.com/g-b.png', label: 'Group B' },
                  { url: '/files/handout-pdf', label: 'Group C notes' },
                ],
              }
            : s,
        ),
      })),
    });
    const days = recapDays(buildAgenda(many), isImage);
    expect(days[0]!.sessions[0]!.posters.map((p) => p.label)).toEqual(['', 'Group B']);
  });

  it('points Home at the latest day that has started', () => {
    const days = recapDays(buildAgenda(config), isImage);
    const first = config.days[0]!.date;
    expect(latestRecapDay(days, '2000-01-01')).toBeNull();
    expect(latestRecapDay(days, first)?.dayId).toBe(config.days[0]!.id);
  });

  it('tells pictures from other files by name', () => {
    expect(looksLikeImage('https://x.test/a.JPG')).toBe(true);
    expect(looksLikeImage('https://x.test/a.webp?v=2')).toBe(true);
    expect(looksLikeImage('https://x.test/a.pdf')).toBe(false);
  });
});
