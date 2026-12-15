/**
 * "D&I Power Summit in numbers": the engagement summary for the big screen,
 * shown before the podium at the closing. Engagement only (no attendance):
 * how much people shared, liked, commented, answered and rated.
 * Pure functions, see numbers.test.ts.
 */
import { wallClockInZone } from '@/lib/time';

/** The presenter reveals the page in steps: headline, tiles, pulse, highlights. */
export const NUMBERS_STEPS = 4;
export const NUMBERS_STEP_NAMES = [
  'The headline total',
  'The tiles',
  'The pulse per hour and each day',
  'The most liked photo and comment',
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
  comments: {
    id: string;
    text: string;
    name: string;
    likes: number;
    createdAt: string;
    onPhoto: boolean;
    sessionTitle?: string;
  }[];
  /** Likes on talk comments. */
  commentLikes: { at: string }[];
  feedback: { at: string }[];
  pollVotes: { at: string }[];
  totalPoints: number;
  /** People with at least one point. */
  people: number;
};

export type NumbersTile = { key: string; label: string; value: number };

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
  tiles: NumbersTile[];
  pulse: PulseDay[];
  /** The busiest hour: "Day 2, 9pm". Null when nothing happened. */
  peak: { label: string; count: number } | null;
  topPhoto: { id: string; caption: string; likes: number; by?: string } | null;
  topComment: { text: string; name: string; likes: number; sessionTitle?: string } | null;
};

// The pulse runs from 7am to 11pm each day; earlier or later counts in the edge hour.
export const FIRST_HOUR = 7;
export const LAST_HOUR = 23;

function hourLabel(h: number): string {
  if (h === 0 || h === 24) return '12am';
  if (h === 12) return '12pm';
  return h < 12 ? `${h}am` : `${h - 12}pm`;
}

export function buildEventNumbers(input: NumbersInput): EventNumbers {
  const talkComments = input.comments.filter((c) => !c.onPhoto);
  const photoComments = input.comments.filter((c) => c.onPhoto);
  const tiles: NumbersTile[] = [
    { key: 'photos', label: 'Photos shared', value: input.photos.length },
    { key: 'photoLikes', label: 'Photo likes', value: input.photoLikes.length },
    { key: 'comments', label: 'Session comments', value: talkComments.length },
    { key: 'photoComments', label: 'Photo comments', value: photoComments.length },
    { key: 'commentLikes', label: 'Comment likes', value: input.commentLikes.length },
    { key: 'feedback', label: 'Feedback sent', value: input.feedback.length },
    { key: 'polls', label: 'Poll answers', value: input.pollVotes.length },
    { key: 'points', label: 'Points earned', value: input.totalPoints },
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

  let peak: EventNumbers['peak'] = null;
  for (const d of pulse) {
    d.hours.forEach((count, slot) => {
      if (count > 0 && (!peak || count > peak.count)) {
        peak = { label: `${d.label}, ${hourLabel(FIRST_HOUR + slot)}`, count };
      }
    });
  }

  // Most liked first; equal likes keep the earlier one.
  const likesPerPhoto = new Map<string, number>();
  for (const l of input.photoLikes) {
    likesPerPhoto.set(l.photoId, (likesPerPhoto.get(l.photoId) ?? 0) + 1);
  }
  let topPhoto: EventNumbers['topPhoto'] = null;
  for (const p of [...input.photos].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const likes = likesPerPhoto.get(p.id) ?? 0;
    if (likes > 0 && (!topPhoto || likes > topPhoto.likes)) {
      topPhoto = { id: p.id, caption: p.caption, likes, by: p.by };
    }
  }
  let topComment: EventNumbers['topComment'] = null;
  for (const c of [...talkComments].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (c.likes > 0 && (!topComment || c.likes > topComment.likes)) {
      topComment = { text: c.text, name: c.name, likes: c.likes, sessionTitle: c.sessionTitle };
    }
  }

  return {
    total: times.length,
    people: input.people,
    tiles,
    pulse,
    peak,
    topPhoto,
    topComment,
  };
}
