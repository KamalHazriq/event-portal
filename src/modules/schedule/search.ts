/**
 * Searching and filtering the agenda: by words (title, description, room,
 * speakers) and by kind of session. Pure functions; see search.test.ts.
 */
import type { SessionType } from '@/lib/event-schema';

import { sessionTypeLabel, type ResolvedSession } from './logic';

/** Lower case, accents dropped, so "cafe" finds "Café". */
function fold(text: string): string {
  return text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Everything a person might type to find this session. */
function haystack(session: ResolvedSession): string {
  return fold(
    [
      session.title,
      session.description,
      session.room,
      sessionTypeLabel(session.type),
      ...session.speakers.flatMap((s) => [s.name, s.title, s.organisation]),
    ].join(' '),
  );
}

/** True when every word typed is found somewhere in the session. An empty search matches all. */
export function matchesSearch(session: ResolvedSession, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = haystack(session);
  return words.every((word) => text.includes(word));
}

/** Sessions that match the words and, when any kinds are chosen, one of those kinds. */
export function filterSessions(
  sessions: ResolvedSession[],
  query: string,
  types: SessionType[],
): ResolvedSession[] {
  return sessions.filter(
    (s) => (types.length === 0 || types.includes(s.type)) && matchesSearch(s, query),
  );
}

/** The kinds of session on the agenda, in a fixed order, for the filter chips. */
export function typesInUse(
  sessions: ResolvedSession[],
  order: readonly SessionType[],
): SessionType[] {
  const used = new Set(sessions.map((s) => s.type));
  return order.filter((t) => used.has(t));
}
