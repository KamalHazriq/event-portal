/**
 * Gathers what the points are worked out from, and who this device is.
 * See logic.ts for the rules.
 */
import { cache } from 'react';

import { getData, type Attendee } from '@/data';
import { getEventConfig } from '@/lib/config';
import { localDateTimeToInstant, wallClockInZone } from '@/lib/time';
import { isPhotoSession } from '@/modules/photos/social';
import { currentDeviceId } from '@/modules/backup/server';

import {
  BONUS_KEY,
  EARLY_KEY,
  FINAL_KEY,
  FINAL_SHOWN_KEY,
  FREEZE_KEY,
  LOCK_KEY,
  parseFrozen,
  type FrozenPoints,
  earlyLocalDateTime,
  parseEarlyCutoffs,
  computeScores,
  parseBonus,
  rankPeople,
  type PersonRow,
  type Score,
  type ScoreSources,
} from './logic';

export type Scoreboard = {
  scores: Map<string, Score>;
  people: PersonRow[];
  /** When the points were frozen (ISO time), or null while they count live. */
  frozenAt: string | null;
};

// The projector, the podium and the admin page all ask for this every few
// seconds, and it is a dozen queries: kept for a moment so they share one.
const SCOREBOARD_TTL_MS = 2_500;
let kept: { at: number; value: Scoreboard } | null = null;

/** Call after a change to points the secretariat makes by hand, so it shows at once. */
export function forgetScoreboard(): void {
  kept = null;
}

/** Everything at once. A few small queries: the whole event is a few hundred rows. */
export async function loadScoreboard(options: { shared?: boolean } = {}): Promise<Scoreboard> {
  // Only the projector and the admin controls share a recent copy. Anything a
  // person has just done (joining, checking in) reads fresh.
  if (options.shared && kept && Date.now() - kept.at < SCOREBOARD_TTL_MS) return kept.value;
  const frozen = parseFrozen(await getData().settings.get(FREEZE_KEY));
  const value = frozen ? await frozenScoreboard(frozen) : await computeLiveScoreboard();
  kept = { at: Date.now(), value };
  return value;
}

/** The frozen totals, ranked with today's names (a name fixed after freezing shows fixed). */
async function frozenScoreboard(frozen: FrozenPoints): Promise<Scoreboard> {
  const scores = new Map(frozen.scores.map((s) => [s.attendeeId, s]));
  const attendees = await getData().attendees.list();
  return { scores, people: rankPeople(scores, attendees), frozenAt: frozen.at };
}

/** Whether the points are frozen, and whether attendees may see their place. */
export async function readFreeze(): Promise<{ frozen: FrozenPoints | null; locked: boolean }> {
  const data = getData();
  const [frozen, locked] = await Promise.all([
    data.settings.get(FREEZE_KEY),
    data.settings.get(LOCK_KEY),
  ]);
  return { frozen: parseFrozen(frozen), locked: locked === '1' };
}

/** The saved final standings, and whether everyone may see them now. */
export async function readFinal(): Promise<{ final: FrozenPoints | null; shown: boolean }> {
  const data = getData();
  const [final, shown] = await Promise.all([
    data.settings.get(FINAL_KEY),
    data.settings.get(FINAL_SHOWN_KEY),
  ]);
  return { final: parseFrozen(final), shown: shown === '1' };
}

/** The final standings ranked, with today's names. */
export async function finalScoreboard(final: FrozenPoints): Promise<Scoreboard> {
  return frozenScoreboard(final);
}

/** When the points were last frozen, from the secretariat's log, or null. */
export async function lastFreezeAt(): Promise<string | null> {
  const entries = await getData().activity.recent(5000);
  return entries.find((e) => e.action.startsWith('Froze the points'))?.at ?? null;
}

/**
 * Counts everything as it stands now, ignoring any freeze. For freezing itself.
 * With `asOf`, counts only what was done by then: used to rebuild the
 * standings at the moment of a freeze that was later undone. Likes on talk
 * comments carry no time, so they all count; anything removed since is gone.
 */
export async function computeLiveScoreboard(options: { asOf?: Date } = {}): Promise<Scoreboard> {
  const config = getEventConfig();
  const data = getData();
  const cutoff = options.asOf?.getTime() ?? Infinity;
  const by = (iso: string | undefined) => !iso || new Date(iso).getTime() <= cutoff;

  const qaSessions = config.days.flatMap((d) => d.sessions).filter((s) => s.qaEnabled);
  const [attendees, links, checkInsByDay, feedback, polls, photos, questionLists] =
    await Promise.all([
      data.attendees.list(),
      data.players.links(),
      Promise.all(config.days.map((day) => data.checkIns.listByDay(day.id))),
      config.features.feedback ? data.feedback.listSenders() : Promise.resolve([]),
      config.features.polls ? data.polls.list() : Promise.resolve([]),
      config.features.photoWall ? data.photos.list('approved') : Promise.resolve([]),
      config.features.qa
        ? Promise.all(qaSessions.map((s) => data.questions.listBySession(s.id)))
        : Promise.resolve([]),
    ]);
  const bonusRaw = await data.settings.get(BONUS_KEY);
  const [voteLists, reactions, comments, photoLikes, commentLikes] = await Promise.all([
    Promise.all(polls.map((poll) => data.polls.votes(poll.id))),
    config.features.reactions ? data.reactions.participation() : Promise.resolve([]),
    config.features.comments ? data.comments.listApproved() : Promise.resolve([]),
    config.features.photoWall ? data.photos.allLikes() : Promise.resolve([]),
    config.features.comments ? data.comments.allLikes() : Promise.resolve([]),
  ]);
  const tz = config.event.timezone;
  const dayOf = (iso: string) => wallClockInZone(tz, new Date(iso)).date;
  // Likes count only on photos that are on the wall.
  const photoOwner = new Map(photos.map((p) => [p.id, p.deviceId]));

  const cutoffs = parseEarlyCutoffs(await data.settings.get(EARLY_KEY));
  const dayStarts: ScoreSources['dayStarts'] = {};
  for (const day of config.days) {
    // The secretariat's own cut-off for the day, else the day's first session.
    const first = cutoffs[day.id] ?? [...day.sessions].map((s) => s.start).sort()[0];
    const instant = first
      ? localDateTimeToInstant(earlyLocalDateTime(day.date, first), config.event.timezone)
      : null;
    dayStarts[day.id] = instant?.toISOString();
  }

  const scores = computeScores({
    links: links.filter((l) => by(l.linkedAt)),
    checkIns: checkInsByDay
      .flat()
      .filter((c) => by(c.at))
      .map((c) => ({
        attendeeId: c.attendeeId,
        dayId: c.dayId,
        at: c.at,
      })),
    dayStarts,
    feedback: feedback
      .filter((f) => by(f.at))
      .map((f) => ({
        formId: f.formId,
        deviceId: f.deviceId,
        attendeeId: f.attendeeId,
      })),
    pollVotes: voteLists
      .flat()
      .filter((v) => by(v.at))
      .map((v) => ({ pollId: v.pollId, deviceId: v.deviceId })),
    photos: photos
      .filter((p) => by(p.createdAt))
      .map((p) => ({
        id: p.id,
        deviceId: p.deviceId,
        day: wallClockInZone(config.event.timezone, new Date(p.createdAt)).date,
      })),
    questions: questionLists
      .flat()
      .filter((q) => q.status !== 'hidden')
      .map((q) => ({ id: q.id, deviceId: q.deviceId, sessionId: q.sessionId })),
    reactions,
    // Comments on talks only: a comment under a photo is not a talk comment.
    comments: comments
      .filter((c) => !isPhotoSession(c.sessionId) && by(c.createdAt))
      .map((c) => ({ id: c.id, deviceId: c.deviceId, sessionId: c.sessionId })),
    likes: [
      ...photoLikes
        .filter((l) => photoOwner.has(l.photoId) && by(l.at))
        .map((l) => ({
          ref: `photo:${l.photoId}`,
          deviceId: l.deviceId,
          day: dayOf(l.at),
          ownerDeviceId: photoOwner.get(l.photoId),
        })),
      // Likes on talk comments; a comment under a photo has no likes button.
      ...commentLikes
        .filter((l) => !isPhotoSession(l.sessionId))
        .map((l) => ({
          ref: `comment:${l.commentId}`,
          deviceId: l.deviceId,
          day: dayOf(l.at),
          ownerDeviceId: l.ownerDeviceId,
        })),
    ],
    photoComments: comments
      .filter((c) => isPhotoSession(c.sessionId) && by(c.createdAt))
      .map((c) => ({ id: c.id, deviceId: c.deviceId, day: dayOf(c.createdAt) })),
    bonus: parseBonus(bonusRaw).filter((b) => by(b.at)),
  });

  return {
    scores,
    people: rankPeople(scores, attendees),
    frozenAt: null,
  };
}

/** The person this device is signed in as, or null. */
// Asked by the page, the banners and the name check alike: looked up once
// per request, not once per asker.
export const currentPlayer = cache(async (): Promise<Attendee | null> => {
  const deviceId = await currentDeviceId();
  if (!deviceId) return null;
  const data = getData();
  const attendeeId = await data.players.ownerOf(deviceId);
  return attendeeId ? data.attendees.get(attendeeId) : null;
});

/** The moment before which a scan on this day counts as early, or null. */
export async function earlyInstantFor(dayId: string): Promise<Date | null> {
  const config = getEventConfig();
  const day = config.days.find((d) => d.id === dayId);
  if (!day) return null;
  const cutoffs = parseEarlyCutoffs(await getData().settings.get(EARLY_KEY));
  const first = cutoffs[day.id] ?? [...day.sessions].map((s) => s.start).sort()[0];
  return first
    ? localDateTimeToInstant(earlyLocalDateTime(day.date, first), config.event.timezone)
    : null;
}

/** What each day's attendance is worth, for the points pages. */
export async function attendanceRules(): Promise<
  {
    dayId: string;
    label: string;
    date: string;
    earlyBy: string;
    defaultEarlyBy: string;
    early: number;
    late: number;
  }[]
> {
  const config = getEventConfig();
  const data = getData();
  const cutoffs = parseEarlyCutoffs(await data.settings.get(EARLY_KEY));
  return Promise.all(
    config.days.map(async (day) => {
      const first = [...day.sessions].map((s) => s.start).sort()[0] ?? '09:00';
      const before = await earlyInstantFor(day.id);
      const scans = await data.checkIns.listByDay(day.id).catch(() => []);
      const early = before ? scans.filter((c) => Date.parse(c.at) < before.getTime()).length : 0;
      return {
        dayId: day.id,
        label: day.label,
        date: day.date,
        earlyBy: earlyLocalDateTime(day.date, cutoffs[day.id] ?? first),
        defaultEarlyBy: earlyLocalDateTime(day.date, first),
        early,
        late: scans.length - early,
      };
    }),
  );
}

/** Staff numbers as typed: spaces gone, capitals not counted. */
export function cleanStaffNumber(typed: string): string {
  return typed.replace(/\s+/g, '').slice(0, 40);
}

/** The person with this staff number, whatever capitals were typed. */
export async function findByStaffNumber(typed: string): Promise<Attendee | null> {
  const clean = cleanStaffNumber(typed);
  if (!clean) return null;
  const attendees = getData().attendees;
  return (
    (await attendees.findByStaffNo(clean)) ??
    (await attendees.findByStaffNo(clean.toUpperCase())) ??
    (await attendees.findByStaffNo(clean.toLowerCase()))
  );
}
