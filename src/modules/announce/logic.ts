/**
 * Announcements: one short message from the secretariat, shown at the top of
 * every attendee page (and, if chosen, sent to phones that turned on alerts).
 * Kept in the settings table: the current one and the last few sent.
 */
export const ANNOUNCE_KEYS = { current: 'announce.current', history: 'announce.history' } as const;

/** Past this many characters an announcement may be cut on small screens: the page warns. */
export const ANNOUNCE_SOFT_CHARS = 200;
/** A safety cap only: long messages are allowed, with a warning. */
export const ANNOUNCE_MAX_CHARS = 1000;
/** An announcement nobody removed disappears by itself after this long. */
export const ANNOUNCE_HOURS = 12;
export const HISTORY_SIZE = 10;

export type Announcement = {
  id: string;
  text: string;
  /** A page in the portal to open, such as "/agenda". Empty for none. */
  href: string;
  at: string;
  /** How many phones it was sent to as a notification, or null if not sent. */
  pushed: number | null;
  /** "team": sent to the secretariat phones only, and never shown to attendees. */
  audience?: 'team';
  /** Also shown as a banner on the big screen. Older announcements, with no value, count as yes. */
  screen?: boolean;
  /** How long the banner stays up, in minutes. 0: until it is taken down. Older ones: 12 hours. */
  minutes?: number;
  /** Put up by the portal itself (the 10 minute talk reminder), not by a person. */
  auto?: boolean;
};

/**
 * Whether an automatic banner may go up now: never over one a person posted
 * that is still showing, so "Buses leave at 5 pm" is not pushed off the
 * screen by a talk reminder. An earlier automatic one can be replaced.
 */
export function bannerFree(current: Announcement | null, now: Date): boolean {
  return !isLive(current, now) || current.auto === true;
}

/** The choices on the Announce page: how long a banner stays up. */
export const DURATION_CHOICES = [
  { minutes: 15, label: '15 minutes' },
  { minutes: 30, label: '30 minutes' },
  { minutes: 60, label: '1 hour' },
  { minutes: 120, label: '2 hours' },
  { minutes: 0, label: 'Until I remove it' },
] as const;
export const DEFAULT_DURATION = 60;

export function parseDuration(value: unknown): number {
  const n = Number(value);
  return DURATION_CHOICES.some((c) => c.minutes === n) ? n : DEFAULT_DURATION;
}

/** Only paths inside the portal, never another site. */
export function safeHref(value: string): string {
  const v = value.trim();
  return /^\/[a-z0-9/_-]*$/i.test(v) && !v.startsWith('//') ? v : '';
}

function isAnnouncement(value: unknown): value is Announcement {
  const a = value as Announcement;
  return (
    !!a &&
    typeof a.id === 'string' &&
    typeof a.text === 'string' &&
    typeof a.href === 'string' &&
    typeof a.at === 'string'
  );
}

export function parseAnnouncement(raw: string | null): Announcement | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return isAnnouncement(value) ? { ...value, href: safeHref(value.href) } : null;
  } catch {
    return null;
  }
}

export function parseHistory(raw: string | null): Announcement[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter(isAnnouncement).slice(0, HISTORY_SIZE) : [];
  } catch {
    return [];
  }
}

/** Still showing: posted less than its duration ago (12 hours if none was set). */
export function isLive(a: Announcement | null, now: Date): a is Announcement {
  if (!a) return false;
  const at = Date.parse(a.at);
  if (!Number.isFinite(at)) return false;
  if (a.minutes === 0) return true;
  const minutes = a.minutes ?? ANNOUNCE_HOURS * 60;
  return now.getTime() - at < minutes * 60 * 1000;
}

/** Minutes left on the banner, or null when it stays until taken down. */
export function minutesLeft(a: Announcement, now: Date): number | null {
  if (a.minutes === 0) return null;
  const at = Date.parse(a.at);
  const minutes = a.minutes ?? ANNOUNCE_HOURS * 60;
  return Math.max(0, Math.ceil((at + minutes * 60_000 - now.getTime()) / 60_000));
}

/** Tidies what was typed: one line of plain text, cut to the limit. */
export function cleanAnnouncementText(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, ANNOUNCE_MAX_CHARS);
}

/* --------------------------------------------------------- phone alerts */

export type AlertSupport = 'unknown' | 'unsupported' | 'install-first' | 'blocked' | 'ready';

/**
 * Whether this device can turn on alerts. iPhones and iPads only allow it
 * from the home screen (Share, Add to Home Screen), so they are told that
 * first rather than shown a button that does nothing.
 */
export function alertSupport(env: {
  serviceWorker: boolean;
  pushManager: boolean;
  notification: boolean;
  ios: boolean;
  standalone: boolean;
  permission: 'default' | 'granted' | 'denied' | null;
}): AlertSupport {
  if (env.ios && !env.standalone) return 'install-first';
  if (!env.serviceWorker || !env.pushManager || !env.notification) return 'unsupported';
  if (env.permission === 'denied') return 'blocked';
  return 'ready';
}

/* ------------------------------------------------- feedback reminders */

export const NUDGE_KEYS = {
  enabled: 'announce.feedbackNudges',
  sentFor: (sessionId: string) => `announce.nudged.${sessionId}`,
  /** The one "how was the whole summit?" push, when the last session is over. */
  eventSent: 'announce.nudged.event',
} as const;

/** How long after a talk ends the reminder can still go out. */
export const NUDGE_WINDOW_MINUTES = 15;

/**
 * Manual mode on Live control: the session someone just moved on from. Its
 * reminder is due then, whatever its printed end, so a talk that ran late
 * still gets one. {"id":"s1","date":"2026-12-14","at":"<ISO time>"}.
 */
export const JUST_ENDED_KEY = 'announce.justEnded';

export function justEndedId(raw: string | null, today: string, nowMs: number): string | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { id?: unknown; date?: unknown; at?: unknown };
    const at = typeof v.at === 'string' ? Date.parse(v.at) : NaN;
    if (
      typeof v.id === 'string' &&
      v.date === today &&
      Number.isFinite(at) &&
      nowMs - at < NUDGE_WINDOW_MINUTES * 60_000
    ) {
      return v.id;
    }
  } catch {
    // Not readable: nothing just ended.
  }
  return null;
}

/**
 * Talks whose feedback reminder is due now: feedback on, ended within the
 * last NUDGE_WINDOW_MINUTES today, and not reminded yet. A projector or
 * admin page that was closed for a while does not send old reminders.
 */
export function dueFeedbackNudges<
  S extends { id: string; feedbackEnabled: boolean; hidden?: boolean; end: string },
>(
  days: { date: string; sessions: S[] }[],
  now: { date: string; minutes: number },
  alreadySent: (sessionId: string) => boolean,
  toMinutes: (clock: string) => number,
): S[] {
  const today = days.find((d) => d.date === now.date);
  if (!today) return [];
  return today.sessions.filter((s) => {
    if (!s.feedbackEnabled || s.hidden) return false;
    const end = toMinutes(s.end);
    return now.minutes >= end && now.minutes < end + NUDGE_WINDOW_MINUTES && !alreadySent(s.id);
  });
}

/**
 * Push addresses come from the phone's browser, so the server only sends to
 * the browser makers' push services, never to an address someone typed in.
 * Hosts ending in ".invalid" can never resolve, so tests may use them.
 */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^android\.googleapis\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/,
  /(^|\.)notify\.windows\.com$/,
  /(^|\.)push\.apple\.com$/,
  /\.invalid$/,
];

export function isPushServiceUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && PUSH_HOSTS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
}

/** The text to put on the big screen, or null: nothing live, team only, or switched off for the screen. */
export function screenAnnouncement(a: Announcement | null, now: Date): string | null {
  if (!isLive(a, now) || a.audience === 'team' || a.screen === false) return null;
  return a.text;
}
