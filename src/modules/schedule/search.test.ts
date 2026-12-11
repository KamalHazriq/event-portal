import { describe, expect, it } from 'vitest';

import { loadFileConfig } from '@/lib/config';
import { sessionTypes } from '@/lib/event-schema';

import { buildAgenda } from './logic';
import { filterSessions, matchesSearch, typesInUse } from './search';

const agenda = buildAgenda(loadFileConfig());
const all = agenda.sessions;

describe('agenda search', () => {
  it('matches every session when nothing is typed', () => {
    expect(filterSessions(all, '  ', [])).toHaveLength(all.length);
  });

  it('finds by title, ignoring capitals', () => {
    const first = all.find((s) => s.title.length > 6)!;
    const word = first.title.split(/\s+/).find((w) => w.length > 3)!;
    expect(filterSessions(all, word.toUpperCase(), []).map((s) => s.id)).toContain(first.id);
  });

  it('finds by speaker name', () => {
    const withSpeaker = all.find((s) => s.speakers.length > 0)!;
    const name = withSpeaker.speakers[0]!.name;
    expect(matchesSearch(withSpeaker, name)).toBe(true);
  });

  it('needs every word to match', () => {
    const s = all[0]!;
    expect(matchesSearch(s, `${s.title} zzzz-not-here`)).toBe(false);
  });

  it('filters by kind of session', () => {
    const meals = filterSessions(all, '', ['meal']);
    expect(meals.length).toBeGreaterThan(0);
    expect(meals.every((s) => s.type === 'meal')).toBe(true);
  });

  it('lists only the kinds in use, in order', () => {
    const used = typesInUse(all, sessionTypes);
    expect(used.length).toBeGreaterThan(0);
    expect(used).toEqual(sessionTypes.filter((t) => used.includes(t)));
  });
});
