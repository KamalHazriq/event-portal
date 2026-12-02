/**
 * Ready-made messages for Admin → Announce. Tapping one fills in the message
 * and the link; nothing is sent until the admin posts it. Times and rooms
 * come from the agenda of the day in question, so they stay right when the
 * agenda changes.
 */
import type { EventConfig } from '@/lib/event-schema';
import { formatClock, toMinutes } from '@/lib/time';
import { EVENT_FORM_SLUG } from '@/modules/feedback/logic';

export type Suggestion = {
  /** When to send it, such as "Morning" or "Lunch, 12:30 pm". */
  when: string;
  text: string;
  /** Where tapping it opens: one of the choices in "Tapping it opens". */
  href: string;
  /** The words for a link that is not in the list yet, such as one talk's form. */
  hrefLabel?: string;
  /** Tick "Also send it as a notification"? Off when phones already get this alert by itself. */
  push: boolean;
  /** Why it is banner only, when it is. */
  note?: string;
};

type Day = EventConfig['days'][number];

/** The day to suggest for: today during the event, else the first or last day. */
export function suggestionDay(config: EventConfig, today: string): Day {
  const days = config.days;
  const first = days[0]!;
  const last = days[days.length - 1]!;
  return days.find((d) => d.date === today) ?? (today < first.date ? first : last);
}

export function suggestedMessages(
  config: EventConfig,
  /** The portal's now: follows Live control when a session is put on by hand. */
  now: { date: string; minutes: number },
  /** The early check-in cut-off for that day ("09:00"), if one is set. */
  earlyCutoff: string | null,
  /** Automatic feedback reminders are on (Announce). */
  nudgesOn: boolean,
): Suggestion[] {
  const { features } = config;
  const today = now.date;
  const day = suggestionDay(config, today);
  const isLastDay = day.id === config.days[config.days.length - 1]?.id;
  const sessions = day.sessions.filter((s) => !s.hidden);
  const mealOrBreak = sessions.find(
    (s) => (s.type === 'meal' || s.type === 'break') && !/dinner/i.test(s.title),
  );
  const dinner = sessions.find((s) => /dinner/i.test(s.title));
  const time = earlyCutoff?.slice(-5) ?? null;
  // The talk on now, or the last one that started: its form is the one to rate.
  const rateable =
    day.date === today
      ? sessions.filter((s) => s.feedbackEnabled && toMinutes(s.start) <= now.minutes).at(-1)
      : undefined;

  const list: (Suggestion | false)[] = [
    {
      when: 'Morning',
      text: time
        ? `Good morning! Check in at the desk or kiosk before ${formatClock(time)} for extra points.`
        : 'Good morning! Check in at the desk or kiosk as you arrive.',
      href: features.leaderboard ? '/me' : '/',
      push: true,
    },
    features.schedule && {
      when: rateable ? `After “${rateable.title}”` : 'After a talk',
      text: 'How was that session? Rate it in under a minute.',
      href: rateable && features.feedback ? `/feedback/${rateable.id}` : '/agenda',
      ...(rateable && features.feedback ? { hrefLabel: `Feedback: ${rateable.title}` } : {}),
      push: !nudgesOn,
      ...(nudgesOn
        ? {
            note: 'Banner only: feedback reminders are on, so phones get this alert by themselves.',
          }
        : {}),
    },
    features.photoWall && {
      when: mealOrBreak
        ? `${mealOrBreak.title}, ${formatClock(mealOrBreak.start)}`
        : 'Lunch or tea break',
      text: 'Got a good photo from this morning? Share it: it plays on the big screen.',
      href: '/photos',
      push: true,
    },
    features.polls && {
      when: 'A poll is open',
      text: 'Quick poll open now: one tap to answer.',
      href: '/poll',
      push: false,
      note: 'Banner only: opening a poll already alerts phones.',
    },
    !!dinner && {
      when: `Before dinner, ${formatClock(dinner.start)}`,
      text: `Dinner starts at ${formatClock(dinner.start)}${dinner.room ? ` in the ${dinner.room}` : ''}.`,
      href: features.schedule ? '/agenda' : '/',
      push: true,
    },
    {
      when: 'Lucky draw',
      text: 'Lucky draw in 10 minutes. Be in the hall to win!',
      href: '/',
      push: true,
    },
    features.leaderboard && {
      when: 'Points',
      text: 'Check where you stand on the leaderboard.',
      href: '/leaderboard',
      push: true,
    },
    features.feedback &&
      isLastDay && {
        when: 'Last day',
        text: 'Thank you for coming! Tell us how the summit went.',
        href: `/feedback/${EVENT_FORM_SLUG}`,
        push: true,
      },
  ];
  return list.filter((s): s is Suggestion => Boolean(s));
}
