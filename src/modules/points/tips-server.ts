/**
 * Gathers what the suggestions on Home and My points need, for the person
 * signed in on this phone. Server only. A few small reads; the leaderboard
 * is the shared copy the projector uses, so a hundred phones opening the
 * home page do not each recount it.
 */
import { getData, type Attendee } from '@/data';
import { getEventConfig } from '@/lib/config';
import {
  formatClock,
  fromMinutes,
  localDateTimeToInstant,
  toMinutes,
  wallClockInZone,
  type EventNow,
} from '@/lib/time';
import { readFormSettings } from '@/modules/feedback/settings';

import { earlyInstantFor, loadScoreboard } from './server';
import { pointsTips, type Tip } from './tips';

export async function tipsFor(me: Attendee | null, now: EventNow): Promise<Tip[]> {
  const config = getEventConfig();
  if (!me || !config.features.leaderboard) return [];
  const data = getData();
  const tz = config.event.timezone;
  const today = config.days.find((d) => d.date === now.date) ?? null;

  const [board, links] = await Promise.all([
    loadScoreboard({ shared: true }).catch(() => null),
    data.players.links().catch(() => []),
  ]);
  const myDevices = new Set(links.filter((l) => l.attendeeId === me.id).map((l) => l.deviceId));

  const row = board?.people.find((p) => p.attendeeId === me.id) ?? null;
  const rank = row ? { rank: row.rank, of: board?.people.length ?? 0, points: row.points } : null;
  if (!today) return pointsTips({ rank, toRate: [], photosToday: null, earlyBy: null });

  // Talks today that have ended, ask for feedback, are open, and are not rated yet.
  const ended = today.sessions.filter(
    (s) => s.feedbackEnabled && !s.hidden && toMinutes(s.end) <= now.minutes,
  );
  const toRate: { id: string; title: string }[] = [];
  if (config.features.feedback) {
    for (const s of ended) {
      const [settings, entries] = await Promise.all([
        readFormSettings(s.id),
        data.feedback.listByForm(s.id).catch(() => []),
      ]);
      if (!settings.open) continue;
      const done = entries.some((e) => e.attendeeId === me.id || myDevices.has(e.deviceId));
      if (!done) toRate.push({ id: s.id, title: s.title });
    }
  }

  // Photos shared today from their phones, waiting or on the wall.
  let photosToday: number | null = null;
  if (config.features.photoWall) {
    const photos = await data.photos.list().catch(() => []);
    photosToday = photos.filter(
      (p) =>
        myDevices.has(p.deviceId) &&
        p.status !== 'rejected' &&
        wallClockInZone(tz, new Date(p.createdAt)).date === today.date,
    ).length;
  }

  // Before today's early cut-off and not checked in yet.
  let earlyBy: string | null = null;
  const [cutoff, scans] = await Promise.all([
    earlyInstantFor(today.id),
    data.checkIns.listByDay(today.id).catch(() => []),
  ]);
  const nowInstant = localDateTimeToInstant(`${now.date}T${fromMinutes(now.minutes)}`, tz);
  if (cutoff && nowInstant && nowInstant < cutoff && !scans.some((c) => c.attendeeId === me.id)) {
    const at = wallClockInZone(tz, cutoff);
    earlyBy = formatClock(fromMinutes(at.minutes));
  }

  return pointsTips({ rank, toRate, photosToday, earlyBy });
}
