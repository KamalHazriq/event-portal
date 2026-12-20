/**
 * The after-event sheets of the report: points, the final standings, every
 * photo, and the summit in numbers. Pure, see extra-sheets.test.ts.
 */
import type { CellValue, SheetInput } from '@/lib/xlsx/write';
import type { EventNumbers } from '@/modules/big-screen/numbers';
import { FIRST_HOUR } from '@/modules/big-screen/numbers';
import { earns, POINT_LABELS, POINTS, type PointKind } from '@/modules/points/logic';

export type PointsRow = {
  rank: number;
  name: string;
  department: string;
  secretariat: boolean;
  total: number;
  bonus: number;
  counts: Partial<Record<PointKind, number>>;
};

export type PhotoRow = {
  /** Its file name in the photos zip (photo-001.jpg); empty if not approved. */
  file: string;
  sharedAt: string;
  day: string;
  by: string;
  caption: string;
  status: string;
  likes: number;
  comments: number;
};

export type LikeRow = {
  /** Local date and time of the like; empty when it was not recorded. */
  at: string;
  day: string;
  kind: 'Photo' | 'Comment';
  /** The photo's file in the zip, or the comment's words. */
  what: string;
  /** The talk for a comment, the caption for a photo. */
  where: string;
  by: string;
  owner: string;
  /** When the comment was posted (comment likes only). */
  commentPostedAt: string;
};

export type ExtraInput = {
  /** Everyone with points now, best first. */
  points?: PointsRow[];
  /** The standings saved when the points were frozen for the closing. */
  finalStandings?: {
    at: string;
    rows: { rank: number; name: string; department: string; total: number }[];
  };
  photoRows?: PhotoRow[];
  /** Every comment under a photo, with the photo's file name. */
  photoComments?: {
    file: string;
    caption: string;
    name: string;
    text: string;
    likes: number;
    status: string;
    postedAt: string;
  }[];
  /**
   * Every like, oldest first. A photo like keeps the time it was given. A
   * like on a comment was stored without a time, so `at` is empty there.
   */
  likes?: LikeRow[];
  numbers?: EventNumbers;
  /** Event day labels, in order, for the per-day columns. */
  dayLabels?: string[];
};

const KINDS = (Object.keys(POINTS) as PointKind[]).filter(earns);

export function buildExtraSheets(input: ExtraInput): SheetInput[] {
  const sheets: SheetInput[] = [];
  const days = input.dayLabels ?? [];

  if (input.numbers) {
    const n = input.numbers;
    sheets.push({
      name: 'In numbers',
      rows: [
        ['What', 'Total', ...days],
        ['Interactions, all kinds', n.total, ...days.map(() => '')],
        ['People taking part', n.people, ...days.map(() => '')],
        ...n.tiles.map((t): CellValue[] => [
          t.label,
          t.value,
          ...days.map((_, i) => t.byDay[i] ?? 0),
        ]),
        ['Points earned', n.points.total, ...days.map(() => '')],
        ['Points per person taking part', n.points.perPerson, ...days.map(() => '')],
      ],
    });
    if (n.pulse.length > 0) {
      const hours = n.pulse[0]!.hours.map(
        (_, i) => `${String(FIRST_HOUR + i).padStart(2, '0')}:00`,
      );
      sheets.push({
        name: 'Activity per hour',
        rows: [
          ['Day', 'Total', ...hours],
          ...n.pulse.map((d): CellValue[] => [d.label, d.total, ...d.hours]),
        ],
      });
    }
  }

  if (input.points && input.points.length > 0) {
    sheets.push({
      name: 'Points',
      rows: [
        [
          'Rank',
          'Name',
          'Department',
          'Secretariat',
          'Points',
          ...KINDS.map((k) => POINT_LABELS[k]),
          'Bonus points',
        ],
        ...input.points.map((p): CellValue[] => [
          p.rank,
          p.name,
          p.department,
          p.secretariat ? 'Yes' : '',
          p.total,
          ...KINDS.map((k) => p.counts[k] ?? 0),
          p.bonus,
        ]),
      ],
    });
  }

  if (input.finalStandings && input.finalStandings.rows.length > 0) {
    sheets.push({
      name: 'Final standings',
      rows: [
        ['Rank', 'Name', 'Department', 'Points'],
        ...input.finalStandings.rows.map((r): CellValue[] => [
          r.rank,
          r.name,
          r.department,
          r.total,
        ]),
        [],
        ['Saved at', input.finalStandings.at],
      ],
    });
  }

  if (input.photoRows && input.photoRows.length > 0) {
    // Most liked first; the file name finds the photo in the zip.
    const rows = [...input.photoRows].sort(
      (a, b) =>
        b.likes - a.likes || b.comments - a.comments || a.sharedAt.localeCompare(b.sharedAt),
    );
    sheets.push({
      name: 'Photos',
      rows: [
        ['File in the zip', 'Likes', 'Comments', 'Caption', 'Shared by', 'Day', 'Shared', 'Status'],
        ...rows.map((p): CellValue[] => [
          p.file,
          p.likes,
          p.comments,
          p.caption,
          p.by,
          p.day,
          p.sharedAt,
          p.status,
        ]),
      ],
    });
  }

  if (input.photoComments && input.photoComments.length > 0) {
    sheets.push({
      name: 'Photo comments',
      rows: [
        ['File in the zip', 'Photo caption', 'Name', 'Comment', 'Likes', 'Status', 'Posted'],
        ...input.photoComments.map((c): CellValue[] => [
          c.file,
          c.caption,
          c.name,
          c.text,
          c.likes,
          c.status,
          c.postedAt,
        ]),
      ],
    });
  }

  if (input.likes && input.likes.length > 0) {
    sheets.push({
      name: 'Likes',
      rows: [
        [
          'Liked at',
          'Day',
          'Liked',
          'Photo file or comment',
          'Caption or talk',
          'Liked by',
          'Belongs to',
          'Comment posted',
        ],
        ...input.likes.map((l): CellValue[] => [
          l.at || 'Not recorded',
          l.day,
          l.kind,
          l.what,
          l.where,
          l.by,
          l.owner,
          l.commentPostedAt,
        ]),
        [],
        [
          'Photo likes keep the time they were given. Likes on comments were saved without a time, so the comment time is shown instead.',
        ],
      ],
    });
  }

  return sheets;
}
