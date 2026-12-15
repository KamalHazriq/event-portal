/**
 * "D&I Power Summit in numbers": the engagement summary for the big screen,
 * shown before the podium at the closing. Engagement only (no attendance):
 * how much people shared, liked, commented, answered and rated.
 * Pure functions, see numbers.test.ts.
 */
import { wallClockInZone } from '@/lib/time';

/** The presenter reveals the page in steps: headline, tiles, then the pulse. */
export const NUMBERS_STEPS = 3;
export const NUMBERS_STEP_NAMES = [
  'The headline total',
  'The tiles',
  'The pulse per hour and each day',
] as const;

export function clampNumbersStep(raw: unknown): number {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, NUMBERS_STEPS - 1);
}

export type NumbersInput = {
  timezone: string;
  days: { id: string; label: string; date: string }[];
  /** Photos on the wall. */
  photos: { id: string; caption: string; createdAt: string; by?: string }[];
  /** Likes on photos that are on the wall. */
  photoLikes: { photoId: string; at: string }[];
  /** Approved comments: talk comments and comments under photos. */
  comments: { createdAt: string; onPhoto: boolean }[];
  /** Likes on talk comments. */
  commentLikes: { at: string }[];
  feedback: { at: string }[];
  pollVotes: { at: string }[];
  totalPoints: number;
  /** People with at least one point. */
  people: number;
};

/**
 * The theme colour family a tile wears: talks, voice (feedback and polls),
 * photos, people (orange).
 */
export type NumbersTone = 'photos' | 'talks' | 'voice' | 'live';

export type NumbersTile = {
  key: string;
  label: string;
  value: number;
  tone: NumbersTone;
  /** How many on each event day, in the order of the days. None for people. */
  byDay?: number[];
};

export type PulseDay = {
  id: string;
  label: string;
  total: number;
  /** One count per hour from FIRST_HOUR to LAST_HOUR, local time. */
  hours: number[];
};

export type EventNumbers = {
  total: number;
  people: number;
  /** Eight tiles: talks and voice first, then photos and the people taking part. */
  tiles: NumbersTile[];
  /** The big box: every point earned, and the average per person taking part. */
  points: { total: number; perPerson: number };
  pulse: PulseDay[];
};

// The pulse runs from 7am to 11pm each day; earlier or later counts in the edge hour.
export const FIRST_HOUR = 7;
export const LAST_HOUR = 23;

export function buildEventNumbers(input: NumbersInput): EventNumbers {
  const talkComments = input.comments.filter((c) => !c.onPhoto);
  const photoComments = input.comments.filter((c) => c.onPhoto);
  const tz = input.timezone;
  const dayIndex = new Map(input.days.map((d, i) => [d.date, i]));
  // How many of these fell on each event day.
  const perDay = (times: string[]): number[] => {
    const counts = input.days.map(() => 0);
    for (const iso of times) {
      const ms = Date.parse(iso);
      if (!Number.isFinite(ms)) continue;
      const i = dayIndex.get(wallClockInZone(tz, new Date(ms)).date);
      if (i !== undefined) counts[i]! += 1;
    }
    return counts;
  };
  const tile = (key: string, label: string, tone: NumbersTone, times: string[]): NumbersTile => ({
    key,
    label,
    tone,
    value: times.length,
    byDay: perDay(times),
  });
  const tiles: NumbersTile[] = [
    tile(
      'comments',
      'Session comments',
      'talks',
      talkComments.map((c) => c.createdAt),
    ),
    tile(
      'commentLikes',
      'Comment likes',
      'talks',
      input.commentLikes.map((l) => l.at),
    ),
    tile(
      'feedback',
      'Feedback sent',
      'voice',
      input.feedback.map((f) => f.at),
    ),
    tile(
      'polls',
      'Polls answered',
      'voice',
      input.pollVotes.map((v) => v.at),
    ),
    tile(
      'photos',
      'Photos shared',
      'photos',
      input.photos.map((p) => p.createdAt),
    ),
    tile(
      'photoComments',
      'Photo comments',
      'photos',
      photoComments.map((c) => c.createdAt),
    ),
    tile(
      'photoLikes',
      'Photo likes',
      'photos',
      input.photoLikes.map((l) => l.at),
    ),
    { key: 'people', label: 'People taking part', tone: 'live', value: input.people },
  ];

  // Every action with its time, for the pulse and the day split.
  const times = [
    ...input.photos.map((p) => p.createdAt),
    ...input.photoLikes.map((l) => l.at),
    ...input.comments.map((c) => c.createdAt),
    ...input.commentLikes.map((l) => l.at),
    ...input.feedback.map((f) => f.at),
    ...input.pollVotes.map((v) => v.at),
  ];
  const span = LAST_HOUR - FIRST_HOUR + 1;
  const pulse: PulseDay[] = input.days.map((d) => ({
    id: d.id,
    label: d.label,
    total: 0,
    hours: Array.from({ length: span }, () => 0),
  }));
  const byDate = new Map(input.days.map((d, i) => [d.date, pulse[i]!]));
  for (const iso of times) {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) continue;
    const clock = wallClockInZone(input.timezone, new Date(ms));
    const day = byDate.get(clock.date);
    if (!day) continue; // before or after the event days
    const hour = Math.floor(clock.minutes / 60);
    const slot = Math.min(span - 1, Math.max(0, hour - FIRST_HOUR));
    day.hours[slot]! += 1;
    day.total += 1;
  }

  return {
    total: times.length,
    people: input.people,
    tiles,
    points: {
      total: input.totalPoints,
      perPerson: input.people > 0 ? Math.round(input.totalPoints / input.people) : 0,
    },
    pulse,
  };
}
