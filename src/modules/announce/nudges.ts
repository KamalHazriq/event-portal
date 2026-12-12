/**
 * Sends the automatic feedback reminders. Server only.
 *
 * Runs every minute from the scheduler (docs/CRON.md), and also after the
 * big screen or the live control page has answered. Each talk is claimed before sending: the database lets exactly
 * one server copy claim it, so a reminder goes out once.
 */
import { getData } from '@/data';
import { getEventConfig } from '@/lib/config';
import { toMinutes, type EventNow } from '@/lib/time';
import { EVENT_FORM_ID } from '@/modules/feedback/logic';
import { readFormSettings } from '@/modules/feedback/settings';

import {
  ANNOUNCE_KEYS,
  bannerFree,
  dueFeedbackNudges,
  JUST_ENDED_KEY,
  justEndedId,
  NUDGE_KEYS,
  parseAnnouncement,
} from './logic';
import { pushToAll } from './push';
import { eventFeedbackReminder, feedbackReminder } from './messages';
import { publishAnnouncement } from './publish';
import {
  dueTalkSoon,
  TALK_SOON_KEYS,
  TALK_SOON_MINUTES,
  talkSoonOn,
  talkSoonText,
  talksOfDay,
} from './talk-soon';

export async function runFeedbackNudges(now: EventNow): Promise<number> {
  if (now.isOverride) return 0; // Never from a test clock.
  const config = getEventConfig();
  if (!config.features.feedback) return 0;
  const data = getData();
  if ((await data.settings.get(NUDGE_KEYS.enabled)) !== 'on') return 0;

  const sent = new Map<string, boolean>();
  const days = config.days;
  for (const s of days.find((d) => d.date === now.date)?.sessions ?? []) {
    sent.set(s.id, (await data.settings.get(NUDGE_KEYS.sentFor(s.id))) !== null);
  }
  const due = dueFeedbackNudges(days, now, (id) => sent.get(id) ?? false, toMinutes);
  // Moved on from by hand on Live control: due now, even if it ran past its printed end.
  const ended = justEndedId(await data.settings.get(JUST_ENDED_KEY), now.date, Date.now());
  const endedSession = days
    .find((d) => d.date === now.date)
    ?.sessions.find((s) => s.id === ended && s.feedbackEnabled && !s.hidden && !sent.get(s.id));
  if (endedSession && !due.some((s) => s.id === endedSession.id)) due.push(endedSession);

  let count = 0;
  for (const session of due) {
    if (!(await readFormSettings(session.id)).open) continue;
    // Only the server copy whose claim succeeds sends it.
    if (!(await data.settings.claim(NUDGE_KEYS.sentFor(session.id), new Date().toISOString()))) {
      continue;
    }
    await pushToAll(feedbackReminder(session)).catch(() => undefined);
    count++;
  }
  // The summit itself is over: one nudge for the whole-event form.
  const lastDay = [...days].sort((a, b) => (a.date < b.date ? -1 : 1)).at(-1);
  const lastEnd = lastDay
    ? Math.max(...lastDay.sessions.filter((s) => !s.hidden).map((s) => toMinutes(s.end)))
    : null;
  if (
    lastDay &&
    lastEnd !== null &&
    (now.date > lastDay.date || (now.date === lastDay.date && now.minutes >= lastEnd)) &&
    (await readFormSettings(EVENT_FORM_ID)).open &&
    (await data.settings.get(NUDGE_KEYS.eventSent)) === null &&
    (await data.settings.claim(NUDGE_KEYS.eventSent, new Date().toISOString()))
  ) {
    await pushToAll(eventFeedbackReminder(config.event.shortName)).catch(() => undefined);
    count++;
  }
  return count;
}

/**
 * "Starting in 10 minutes" before each talk (see talk-soon.ts). It follows
 * the room: running late on Live control moves it too. People coming back
 * from a break get a notification as well as the banner; straight after
 * another talk they are already seated, so phones stay quiet and only the
 * banner changes.
 */
export async function runTalkSoon(now: EventNow): Promise<number> {
  if (now.isOverride) return 0; // Never from a test clock.
  const config = getEventConfig();
  const data = getData();
  if (!talkSoonOn(await data.settings.get(TALK_SOON_KEYS.enabled))) return 0;
  const sessions = config.days.find((d) => d.date === now.date)?.sessions ?? [];
  if (sessions.length === 0) return 0;

  const sent = new Set<string>();
  for (const { session } of talksOfDay(sessions, toMinutes)) {
    if ((await data.settings.get(TALK_SOON_KEYS.sentFor(session.id))) !== null)
      sent.add(session.id);
  }
  // A banner someone posted by hand stays up: the reminder then goes as a
  // notification only, or not at all straight after another talk.
  const free = bannerFree(
    parseAnnouncement(await data.settings.get(ANNOUNCE_KEYS.current)),
    new Date(),
  );
  let count = 0;
  for (const { session, afterBreak } of dueTalkSoon(
    sessions,
    now.minutes,
    (id) => sent.has(id),
    toMinutes,
  )) {
    // Only the server copy whose claim succeeds sends it.
    if (
      !(await data.settings.claim(TALK_SOON_KEYS.sentFor(session.id), new Date().toISOString()))
    ) {
      continue;
    }
    if (!free && !afterBreak) continue;
    await publishAnnouncement({
      text: talkSoonText(session),
      href: `/session/${session.id}`,
      teamOnly: false,
      push: afterBreak,
      minutes: TALK_SOON_MINUTES,
      operator: 'automatic',
      auto: true,
      banner: free,
    }).catch(() => null);
    count++;
  }
  return count;
}
