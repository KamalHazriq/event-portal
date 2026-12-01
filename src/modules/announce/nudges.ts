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

import { dueFeedbackNudges, NUDGE_KEYS } from './logic';
import { pushToAll } from './push';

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

  let count = 0;
  for (const session of due) {
    if (!(await readFormSettings(session.id)).open) continue;
    // Only the server copy whose claim succeeds sends it.
    if (!(await data.settings.claim(NUDGE_KEYS.sentFor(session.id), new Date().toISOString()))) {
      continue;
    }
    await pushToAll({
      title: `How was "${session.title}"?`,
      body: 'Rate it in under a minute. It helps the next summit.',
      url: `/feedback/${session.id}`,
      tag: `feedback-${session.id}`,
    }).catch(() => undefined);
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
    await pushToAll({
      title: `How was ${config.event.shortName}?`,
      body: 'Thank you for coming. Tell us what you thought: it takes a few minutes.',
      url: '/feedback/event',
      tag: 'feedback-event',
    }).catch(() => undefined);
    count++;
  }
  return count;
}
