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

import { earlyInstantFor, loadScoreboard, readFreeze } from './server';
import { pointsTips, type Tip } from './tips';

export async function tipsFor(me: Attendee | null, now: EventNow): Promise<Tip[]> {
  const config = getEventConfig();
  if (!me || !config.features.leaderboard) return [];
  const data = getData();
  const tz = config.event.timezone;
  const today = config.days.find((d) => d.date === now.date) ?? null;

  const [board, links, freeze] = await Promise.all([
    loadScoreboard({ shared: true }).catch(() => null),
    data.players.links().catch(() => []),
    readFreeze().catch(() => ({ locked: false })),
  ]);
  // Frozen: nothing earns points any more, so no tips about earning them.
  if (board?.frozenAt) return [];
  const myDevices = new Set(links.filter((l) => l.attendeeId === me.id).map((l) => l.deviceId));

  const row = board?.people.find((p) => p.attendeeId === me.id) ?? null;
  // A locked leaderboard keeps each place a secret until the podium.
  const rank =
    row && !freeze.locked
      ? { rank: row.rank, of: board?.people.length ?? 0, points: row.points }
      : null;
  if (!today) return pointsTips({ rank, toRate: [], photosToday: null, earlyBy: null });

  // Talks today that have ended, ask for feedback, are open, and are not rated yet.
  const ended = today.sessions.filter(
    (s) => s.feedbackEnabled && !s.hidden && toMinutes(s.end) <= now.minutes,
  );
  const nowInstant = localDateTimeToInstant(`${now.date}T${fromMinutes(now.minutes)}`, tz);

  // Everything below is independent, so it is read side by side.
  const [rated, photos, cutoff, scans] = await Promise.all([
    config.features.feedback
      ? Promise.all(
          ended.map(async (s) => {
            const [settings, entries] = await Promise.all([
              readFormSettings(s.id),
              data.feedback.listByForm(s.id).catch(() => []),
            ]);
            const done = entries.some((e) => e.attendeeId === me.id || myDevices.has(e.deviceId));
            return settings.open && !done ? { id: s.id, title: s.title } : null;
          }),
        )
      : Promise.resolve([]),
    config.features.photoWall ? data.photos.list().catch(() => []) : Promise.resolve(null),
    earlyInstantFor(today.id),
    data.checkIns.listByDay(today.id).catch(() => []),
  ]);
  const toRate = rated.filter((r): r is { id: string; title: string } => r !== null);

  // Photos shared today from their phones, waiting or on the wall.
  const photosToday =
    photos === null
      ? null
      : photos.filter(
          (p) =>
            myDevices.has(p.deviceId) &&
            p.status !== 'rejected' &&
            wallClockInZone(tz, new Date(p.createdAt)).date === today.date,
        ).length;

  // Before today's early cut-off and not checked in yet.
  let earlyBy: string | null = null;
  if (cutoff && nowInstant && nowInstant < cutoff && !scans.some((c) => c.attendeeId === me.id)) {
    earlyBy = formatClock(fromMinutes(wallClockInZone(tz, cutoff).minutes));
  }

  return pointsTips({ rank, toRate, photosToday, earlyBy });
}
