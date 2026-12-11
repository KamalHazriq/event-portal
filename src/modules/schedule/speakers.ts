/**
 * The Speakers page: speakers grouped under the sessions they give.
 *
 * Only speakers on a session people can see are listed, so a name being
 * kept quiet (on no session yet) never shows early. A mystery speaker is
 * already masked by buildAgenda. Pure functions; see
 * speakers.test.ts.
 */
import type { Speaker } from '@/lib/event-schema';

import type { Agenda, ResolvedSession } from './logic';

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

export type SpeakerGroup = {
  session: ResolvedSession;
  /** Each speaker, and whether this is the first session they appear on. */
  speakers: { speaker: Speaker; first: boolean }[];
};

export type SpeakerDay = { dayId: string; label: string; date: string; groups: SpeakerGroup[] };

/**
 * Speakers grouped under the sessions they give, day by day in agenda order.
 * Sessions with no speaker are left out. A speaker on more than one session
 * is marked "first" only where they appear first, so the page shows their
 * full card once and a short pointer after that.
 */
export function speakersBySession(agenda: Agenda): SpeakerDay[] {
  const seen = new Set<string>();
  const days: SpeakerDay[] = [];
  for (const day of agenda.days) {
    const groups: SpeakerGroup[] = [];
    for (const session of day.sessions) {
      if (session.speakers.length === 0) continue;
      groups.push({
        session,
        speakers: session.speakers.map((speaker) => {
          const first = !seen.has(speaker.id);
          seen.add(speaker.id);
          return { speaker, first };
        }),
      });
    }
    if (groups.length > 0) days.push({ dayId: day.id, label: day.label, date: day.date, groups });
  }
  return days;
}
