import { describe, expect, it } from 'vitest';

import { EventConfigSchema } from '@/lib/event-schema';
import { loadFileConfig } from '@/lib/config';

import { buildAgenda } from './logic';
import { bioPreview, speakerPhoto, speakersBySession } from './speakers';

describe('speakersBySession', () => {
  const base = loadFileConfig();
  const config = EventConfigSchema.parse({
    ...base,
    speakers: [
      { id: 'sp-a', name: 'Ana' },
      { id: 'sp-b', name: 'Ben' },
      { id: 'sp-quiet', name: 'Not announced' },
      { id: 'sp-secret', name: 'Secret Guest', bio: 'Hidden bio', mystery: true },
    ],
    days: base.days.map((day, d) => ({
      ...day,
      sessions: day.sessions.map((s, i) => ({
        ...s,
        speakerIds:
          d === 0 && i === 0
            ? ['sp-b']
            : d === 0 && i === 1
              ? ['sp-a', 'sp-b']
              : d === 0 && i === 2
                ? ['sp-quiet']
                : d === 1 && i === 0
                  ? ['sp-secret']
                  : [],
        hidden: d === 0 && i === 2 ? true : s.hidden,
      })),
    })),
  });

  it('groups speakers under visible sessions, full card only the first time', () => {
    const days = speakersBySession(buildAgenda(config));
    const groups = days.flatMap((day) => day.groups);
    expect(groups).toHaveLength(3);
    expect(groups[0]?.speakers).toEqual([
      { speaker: expect.objectContaining({ id: 'sp-b' }), first: true },
    ]);
    expect(groups[1]?.speakers.map((x) => [x.speaker.id, x.first])).toEqual([
      ['sp-a', true],
      ['sp-b', false],
    ]);
    expect(JSON.stringify(days)).not.toContain('Not announced');
  });

  it('never shows a mystery speaker by name, bio or id', () => {
    const days = speakersBySession(buildAgenda(config));
    const text = JSON.stringify(days);
    expect(text).toContain('Mystery speaker');
    expect(text).not.toContain('Secret Guest');
    expect(text).not.toContain('Hidden bio');
    expect(text).not.toContain('sp-secret');
  });
});

describe('bioPreview', () => {
  it('keeps a short bio whole', () => {
    expect(bioPreview('Leads the grid team.')).toBe('Leads the grid team.');
  });

  it('cuts a long bio at a word, with an ellipsis', () => {
    const bio = 'word '.repeat(80).trim();
    const out = bioPreview(bio, 50);
    expect(out.endsWith('word…')).toBe(true);
    expect(out.length).toBeLessThanOrEqual(51);
  });
});

describe('speakerPhoto', () => {
  it('accepts an upload or a file in the portal', () => {
    expect(speakerPhoto('/files/abc123XYZ')).toBe('/files/abc123XYZ');
    expect(speakerPhoto('/speakers/ana.webp')).toBe('/speakers/ana.webp');
  });

  it('refuses anything else', () => {
    expect(speakerPhoto(undefined)).toBeNull();
    expect(speakerPhoto('https://example.com/a.jpg')).toBeNull();
    expect(speakerPhoto('/files/../secret')).toBeNull();
    expect(speakerPhoto('javascript:alert(1)')).toBeNull();
  });
});
