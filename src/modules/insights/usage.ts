/**
 * Usage at a glance, for the review after the event: how many guests used the
 * app, which parts they used, and how many were active each day. Guests only;
 * the secretariat are left out. Pure logic, unit tested.
 */
import type { Attendee, DeviceLink } from '@/data/types';
import { wallClockInZone } from '@/lib/time';
import type { PointKind } from '@/modules/points/logic';

/** One thing a phone did in the app, with when. */
export type UsageEvent = { deviceId: string; attendeeId?: string | null; at: string };

export type UsageInput = {
  attendees: Attendee[];
  links: DeviceLink[];
  /** How many of each thing each person did, from the points counts. */
  counts: Map<string, Record<PointKind, number>>;
  /** Everything people did in the app (not desk check-ins), with times. */
  events: UsageEvent[];
  days: { id: string; label: string; date: string }[];
  timezone: string;
};

export type UsageFeature = { kind: PointKind; label: string; people: number };

export type Usage = {
  guests: number;
  /** Guests who signed in on a phone. */
  signedIn: number;
  /** Guests who did at least one thing in the app. */
  tookPart: number;
  /** Each part of the app, with how many guests used it, most used first. */
  features: UsageFeature[];
  /** Guests who did something in the app on each day. */
  perDay: { id: string; label: string; date: string; people: number }[];
};

/** The parts of the app counted, in plain words. */
export const USAGE_FEATURES: { kind: PointKind; label: string }[] = [
  { kind: 'checkIn', label: 'Checked in at the desk' },
  { kind: 'feedback', label: 'Sent feedback' },
  { kind: 'comment', label: 'Commented on a session' },
  { kind: 'commentLike', label: 'Liked a session comment' },
  { kind: 'poll', label: 'Answered a poll' },
  { kind: 'photo', label: 'Shared a photo' },
  { kind: 'photoLike', label: 'Liked a photo' },
  { kind: 'photoComment', label: 'Commented on a photo' },
];

/** Kinds that mean the person used the app themselves (not a desk scan). */
const IN_APP: PointKind[] = [
  'feedback',
  'comment',
  'commentLike',
  'poll',
  'photo',
  'photoLike',
  'photoComment',
  'question',
  'reaction',
];

export function usageAtAGlance(input: UsageInput): Usage {
  const guests = input.attendees.filter((a) => !a.isSecretariat);
  const guestIds = new Set(guests.map((g) => g.id));
  const ownerOf = new Map(input.links.map((l) => [l.deviceId, l.attendeeId]));

  const signedIn = new Set(input.links.map((l) => l.attendeeId).filter((id) => guestIds.has(id)));

  let tookPart = 0;
  for (const id of guestIds) {
    const counts = input.counts.get(id);
    if (counts && IN_APP.some((k) => counts[k] > 0)) tookPart++;
  }

  const features = USAGE_FEATURES.map(({ kind, label }) => {
    let people = 0;
    for (const id of guestIds) if ((input.counts.get(id)?.[kind] ?? 0) > 0) people++;
    return { kind, label, people };
  })
    .filter((f) => f.people > 0)
    .sort((a, b) => b.people - a.people);

  const activeOn = new Map<string, Set<string>>();
  for (const e of input.events) {
    const who = e.attendeeId ?? ownerOf.get(e.deviceId);
    if (!who || !guestIds.has(who)) continue;
    const date = wallClockInZone(input.timezone, new Date(e.at)).date;
    const set = activeOn.get(date) ?? new Set<string>();
    set.add(who);
    activeOn.set(date, set);
  }
  const perDay = [...input.days]
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((d) => ({ ...d, people: activeOn.get(d.date)?.size ?? 0 }));

  return { guests: guests.length, signedIn: signedIn.size, tookPart, features, perDay };
}

/**
 * Sessions with ratings, best first. Sessions with fewer than `minRatings`
 * go after the rest, since a single 5 says little. Ties: more ratings first.
 */
export function rankByRating<T extends { ratings: number; average: number | null; title: string }>(
  rows: T[],
  minRatings = 3,
): (T & { average: number })[] {
  const rated = rows.filter((r): r is T & { average: number } => r.average !== null);
  return rated.sort((a, b) => {
    const enoughA = a.ratings >= minRatings;
    const enoughB = b.ratings >= minRatings;
    if (enoughA !== enoughB) return enoughA ? -1 : 1;
    return b.average - a.average || b.ratings - a.ratings || a.title.localeCompare(b.title);
  });
}
