/** Reads everything the Insights page needs. Server only. */
import { getData } from '@/data';
import type { EventConfig } from '@/lib/event-schema';
import type { EventNow } from '@/lib/time';
import { moderationOn, PHOTO_KEYS } from '@/modules/photos/logic';
import { computeLiveScoreboard } from '@/modules/points/server';

import type { InsightsInput } from './logic';
import { usageAtAGlance, type Usage, type UsageEvent } from './usage';

export async function loadInsightsInput(
  config: EventConfig,
  now: EventNow,
): Promise<InsightsInput> {
  const data = getData();
  const sessions = config.days.flatMap((d) => d.sessions);
  const [
    attendees,
    perDay,
    feedback,
    photos,
    reactions,
    commentLists,
    links,
    moderation,
    alertPhones,
  ] = await Promise.all([
    data.attendees.list(),
    Promise.all(config.days.map((day) => data.checkIns.listByDay(day.id))),
    data.feedback.listAll(),
    data.photos.list(),
    data.reactions.participation(),
    Promise.all(sessions.map((s) => data.comments.listBySession(s.id))),
    data.players.links(),
    data.settings.get(PHOTO_KEYS.moderation),
    data.push.count().catch(() => 0),
  ]);
  return {
    config,
    attendees,
    checkIns: perDay.flat().map(({ attendee: _attendee, ...checkIn }) => checkIn),
    feedback,
    photos,
    reactions,
    comments: commentLists.flat(),
    links,
    photosModerated: moderationOn(moderation),
    alertPhones,
    now,
  };
}

/** Reads what "Usage at a glance" needs, on top of the Insights input. Server only. */
export async function loadUsage(config: EventConfig, input: InsightsInput): Promise<Usage> {
  const data = getData();
  const [board, polls, photoLikes, commentLikes] = await Promise.all([
    computeLiveScoreboard(),
    config.features.polls ? data.polls.list() : Promise.resolve([]),
    config.features.photoWall ? data.photos.allLikes() : Promise.resolve([]),
    config.features.comments ? data.comments.allLikes() : Promise.resolve([]),
  ]);
  const votes = (await Promise.all(polls.map((p) => data.polls.votes(p.id)))).flat();
  const events: UsageEvent[] = [
    ...input.feedback.map((f) => ({ deviceId: f.deviceId, attendeeId: f.attendeeId, at: f.at })),
    ...votes,
    ...input.photos.map((p) => ({ deviceId: p.deviceId, at: p.createdAt })),
    ...input.comments
      .filter((c) => c.status !== 'hidden')
      .map((c) => ({ deviceId: c.deviceId, at: c.createdAt })),
    ...photoLikes,
    ...commentLikes,
  ];
  return usageAtAGlance({
    attendees: input.attendees,
    links: input.links,
    counts: new Map([...board.scores].map(([id, s]) => [id, s.counts])),
    events,
    days: config.days,
    timezone: config.event.timezone,
  });
}
