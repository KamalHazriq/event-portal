import { describe, expect, it } from 'vitest';

import { EventConfigSchema } from '@/lib/event-schema';
import { loadFileConfig } from '@/lib/config';

import { buildAgenda } from './logic';
import { bioPreview, speakerPhoto, speakersWithSessions } from './speakers';

describe('speakersWithSessions', () => {
  const base = loadFileConfig();

  it('lists only speakers on a visible session, in agenda order', () => {
    const config = EventConfigSchema.parse({
      ...base,
      speakers: [
        { id: 'sp-a', name: 'Ana' },
        { id: 'sp-b', name: 'Ben' },
        { id: 'sp-quiet', name: 'Not announced' },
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
                  : [],
          hidden: d === 0 && i === 2 ? true : s.hidden,
        })),
      })),
    });
    const list = speakersWithSessions(buildAgenda(config));
    expect(list.map((x) => x.speaker.id)).toEqual(['sp-b', 'sp-a']);
    expect(list[0]?.sessions).toHaveLength(2);
    expect(list[1]?.sessions).toHaveLength(1);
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
