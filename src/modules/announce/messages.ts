/**
 * The wording and link of every alert the portal sends, in one place. The
 * automatic sends and the Test notifications page both build their alerts
 * here, so a test shows exactly what attendees and the team will get.
 *
 * Pure: see messages.test.ts.
 */
import { EVENT_FORM_SLUG } from '@/modules/feedback/logic';

import type { PushMessage } from './push';

/** "How was the talk?", after a session with a feedback form ends. */
export function feedbackReminder(session: { id: string; title: string }): PushMessage {
  return {
    title: `How was "${session.title}"?`,
    body: 'Rate it in under a minute. It helps the next summit.',
    url: `/feedback/${session.id}`,
    tag: `feedback-${session.id}`,
  };
}

/** The one "how was the whole summit?" alert, once the last session is over. */
export function eventFeedbackReminder(shortName: string): PushMessage {
  return {
    title: `How was ${shortName}?`,
    body: 'Thank you for coming. Tell us what you thought: it takes a few minutes.',
    url: `/feedback/${EVENT_FORM_SLUG}`,
    tag: 'feedback-event',
  };
}

/** A poll has opened, by hand or at its set time. */
export function pollOpenAlert(shortName: string, question: string): PushMessage {
  return { title: `${shortName}: a poll is open`, body: question, url: '/poll', tag: 'poll-open' };
}

/** To the lucky draw winner's own phone. */
export function luckyDrawWinAlert(shortName: string, prize: string): PushMessage {
  return {
    title: `${shortName}: you won the lucky draw!`,
    body: prize
      ? `${prize}. Collect it at the registration desk.`
      : 'Collect your prize at the registration desk.',
    url: '/',
    tag: 'lucky-draw',
  };
}

/** An announcement, to everyone or to the secretariat team. */
export function announcementAlert(input: {
  shortName: string;
  text: string;
  href: string;
  teamOnly: boolean;
}): PushMessage {
  return {
    title: input.teamOnly ? `Team: ${input.shortName}` : input.shortName,
    body: input.text,
    url: input.href || (input.teamOnly ? '/admin' : '/'),
    tag: input.teamOnly ? 'team-message' : 'announcement',
  };
}

export const TEAM_WAITING = {
  photo: {
    title: 'Photo waiting',
    body: 'A shared photo is waiting for approval.',
    url: '/admin/photos',
  },
  comment: {
    title: 'Comment waiting',
    body: 'A comment is waiting for approval.',
    url: '/admin/comments',
  },
} as const;

/** To the team: a photo or comment is waiting for approval. */
export function teamWaitingAlert(kind: keyof typeof TEAM_WAITING): PushMessage {
  return { ...TEAM_WAITING[kind], tag: `team-${kind}` };
}
