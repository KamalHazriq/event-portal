/**
 * The Speakers page: each speaker with the talks they give.
 *
 * Only speakers on a session people can see are listed, so a name being
 * kept quiet (on no session yet) never shows early. Pure functions; see
 * speakers.test.ts.
 */
import type { Speaker } from '@/lib/event-schema';

import type { Agenda, ResolvedSession } from './logic';

export type SpeakerWithSessions = { speaker: Speaker; sessions: ResolvedSession[] };

/** Speakers in the order they first appear on the agenda, each with their sessions. */
export function speakersWithSessions(agenda: Agenda): SpeakerWithSessions[] {
  const byId = new Map<string, SpeakerWithSessions>();
  for (const session of agenda.sessions) {
    for (const speaker of session.speakers) {
      const entry = byId.get(speaker.id) ?? { speaker, sessions: [] };
      entry.sessions.push(session);
      byId.set(speaker.id, entry);
    }
  }
  return [...byId.values()];
}

/** A bio long enough to fold behind "Read more" on a phone. */
export const SHORT_BIO = 220;

/** The part of a bio shown before "Read more": whole words, then an ellipsis. */
export function bioPreview(bio: string, limit = SHORT_BIO): string {
  if (bio.length <= limit) return bio;
  const cut = bio.slice(0, limit);
  const space = cut.lastIndexOf(' ');
  return `${(space > limit * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:]+$/, '')}…`;
}

/** A speaker photo the portal can show: an upload or a file under /speakers or /branding. */
export function speakerPhoto(path: string | undefined): string | null {
  if (!path) return null;
  return /^\/(files\/[A-Za-z0-9_-]{6,40}|(speakers|branding|venue)\/[\w./-]+)$/.test(path)
    ? path
    : null;
}
