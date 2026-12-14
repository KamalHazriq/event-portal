import type { Agenda, ResolvedSession } from '@/modules/schedule/logic';

export type RecapDay = {
  dayId: string;
  label: string;
  date: string;
  sessions: ResolvedSession[];
};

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
    const sessions = day.sessions.filter(
      (session) => !session.hidden && session.posterUrl && isImage(session.posterUrl),
    );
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
