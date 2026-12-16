import type { Agenda, ResolvedSession } from '@/modules/schedule/logic';

export type RecapDay = {
  dayId: string;
  label: string;
  date: string;
  /** Sessions with picture posters, each with those posters (PDFs left out). */
  sessions: { session: ResolvedSession; posters: SessionPoster[] }[];
};

/** One summary poster of a session, with its name ('' when it has none). */
export type SessionPoster = { url: string; label: string };

/**
 * Every summary poster of a session in order: the main one, then the extra
 * ones (one per group when several groups present in one session).
 */
export function postersOf(session: {
  posterUrl?: string;
  posterLabel?: string;
  morePosters?: { url: string; label?: string }[];
}): SessionPoster[] {
  const out: SessionPoster[] = [];
  if (session.posterUrl) out.push({ url: session.posterUrl, label: session.posterLabel ?? '' });
  for (const p of session.morePosters ?? []) {
    if (p.url) out.push({ url: p.url, label: p.label ?? '' });
  }
  return out;
}

/** True for a poster address that is a picture, judged by its file name. */
export function looksLikeImage(url: string): boolean {
  return /\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i.test(url);
}

/**
 * The days that have summary posters, in agenda order, each with the
 * sessions whose poster is a picture. `isImage` says whether a poster
 * address is a picture (an upload's file type is only known to the server).
 * Days with no picture poster are left out.
 */
export function recapDays(agenda: Agenda, isImage: (url: string) => boolean): RecapDay[] {
  const days: RecapDay[] = [];
  for (const day of agenda.days) {
    const sessions = day.sessions
      .filter((session) => !session.hidden)
      .map((session) => ({
        session,
        posters: postersOf(session).filter((p) => isImage(p.url)),
      }))
      .filter((s) => s.posters.length > 0);
    if (sessions.length > 0) {
      days.push({ dayId: day.id, label: day.label, date: day.date, sessions });
    }
  }
  return days;
}

/**
 * The day the Home button points to: the latest day with posters that has
 * already started (`today` is the event date, YYYY-MM-DD). Null when there
 * is none yet.
 */
export function latestRecapDay(days: RecapDay[], today: string): RecapDay | null {
  const started = days.filter((day) => day.date <= today);
  return started.at(-1) ?? null;
}
