/**
 * The suggestions on Home and My points: what this person can still do for
 * points today. Shown in the page only, never sent as an alert. Each tip
 * appears only when it applies, so a person who has done everything sees
 * just their place on the leaderboard.
 *
 * Pure, see tips.test.ts. The data is gathered in tips-server.ts.
 */
import { DAILY_LIMITS, POINTS } from './logic';

export type TipInput = {
  /** Their place, when they have points. */
  rank: { rank: number; of: number; points: number } | null;
  /** Talks today that have ended, ask for feedback, and they have not rated. */
  toRate: { id: string; title: string }[];
  /** Photos they shared today (not rejected), or null when photos do not apply today. */
  photosToday: number | null;
  /** Set only before the early cut-off on an event day, when they have not checked in. */
  earlyBy: string | null;
};

export type Tip = {
  key: 'early' | 'rate' | 'photo' | 'rank';
  text: string;
  link: { href: string; label: string } | null;
};

export function pointsTips(input: TipInput): Tip[] {
  const tips: Tip[] = [];

  if (input.earlyBy) {
    tips.push({
      key: 'early',
      text:
        POINTS.onTime > 0
          ? `Check in at the desk or kiosk before ${input.earlyBy} for ${POINTS.checkIn + POINTS.onTime} points.`
          : `Check in at the desk or kiosk today for ${POINTS.checkIn} points.`,
      link: null,
    });
  }

  const [first] = input.toRate;
  if (first) {
    const n = input.toRate.length;
    tips.push({
      key: 'rate',
      text: `${n} ${n === 1 ? 'talk' : 'talks'} today still to rate, +${POINTS.feedback} each.`,
      link: { href: `/feedback/${first.id}`, label: `Rate “${first.title}”` },
    });
  }

  if (input.photosToday !== null) {
    const limit = DAILY_LIMITS.photo;
    const left = limit === undefined ? null : limit - input.photosToday;
    if (left === null) {
      // No daily limit: a nudge only for someone who has not shared one today.
      if (input.photosToday === 0) {
        tips.push({
          key: 'photo',
          text: `Share a photo from today: +${POINTS.photo} for every one, no limit.`,
          link: { href: '/photos', label: 'Share a Photo' },
        });
      }
    } else if (left > 0) {
      tips.push({
        key: 'photo',
        text: `Share a photo from today: ${left} more ${left === 1 ? 'counts' : 'count'} for points, +${POINTS.photo} each.`,
        link: { href: '/photos', label: 'Share a Photo' },
      });
    }
  }

  if (input.rank) {
    tips.push({
      key: 'rank',
      text: `You are number ${input.rank.rank} of ${input.rank.of}, with ${input.rank.points} points.`,
      link: { href: '/leaderboard#me', label: 'See where you are' },
    });
  }

  return tips;
}
