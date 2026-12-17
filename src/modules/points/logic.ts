/**
 * Points and the leaderboard.
 *
 * Points are worked out from what people already do in the portal, not
 * stored as they happen. So nothing extra is written per action, an undone
 * check in or a rejected photo loses its points by itself, and someone who
 * signs in on their phone late still gets credit for what that phone did
 * before.
 *
 * A phone counts for a person once it is signed in as them (DeviceLink).
 * Check ins count without signing in, since the desk knows who arrived.
 *
 * Pure functions only, see logic.test.ts.
 */

export const POINTS = {
  /** Signing in on your phone, so the rest can count. */
  joined: 5,
  /** Arriving, per day. */
  checkIn: 10,
  /** Arriving before the day's first session starts. Off since 15 Dec. */
  onTime: 0,
  /** A feedback form sent, per form. Serious input, so it pays the most. */
  feedback: 10,
  /** A poll answered, per poll. */
  poll: 5,
  /** A photo on the wall. */
  photo: 5,
  /** A question asked in the backup Q&A. Not used at this event, so 0. */
  question: 0,
  /** Reacting during a talk. Not used at this event, so 0. */
  reaction: 0,
  /** A comment on a talk that is shown, every one: serious conversation pays. */
  comment: 8,
  /** Liking someone else's photo. */
  photoLike: 1,
  /** Liking someone else's comment on a talk. */
  commentLike: 1,
  /** A comment under a photo. */
  photoComment: 3,
} as const;

/** Kinds that earn points at all; a kind set to 0 is left off every list. */
export function earns(kind: PointKind): boolean {
  return POINTS[kind] !== 0;
}

export type PointKind = keyof typeof POINTS;

/**
 * Kinds that only count so many times a day. None for now: the organiser
 * chose no limits (15 Dec). Add one here, e.g. { photoLike: 20 }, to bring a
 * limit back; the points pages then say so by themselves.
 */
export const DAILY_LIMITS: Partial<Record<PointKind, number>> = {};

/**
 * The limit on each kind, in words, for the points lists. Questions and
 * comments count once per talk: asking in every talk pays, piling into one
 * does not. Only approved (or not hidden) ones count at all.
 */
export const POINT_RULES: Partial<Record<PointKind, string>> = {
  checkIn: 'each day',
  feedback: 'per form',
  poll: 'per poll',
  photo: 'each photo',
  question: 'one per talk',
  reaction: 'once per talk',
  comment: 'each comment',
  photoLike: 'each like',
  commentLike: 'each like',
  photoComment: 'each comment',
};

export const POINT_LABELS: Record<PointKind, string> = {
  joined: 'Registered with the secretariat',
  checkIn: 'Arrived, each day',
  onTime: 'Arrived before the first session',
  feedback: 'Feedback form sent',
  poll: 'Poll answered',
  photo: 'Photo on the wall',
  question: 'Question asked',
  reaction: 'Reacted during a talk',
  comment: 'Commented on a session',
  photoLike: 'Liked a photo',
  commentLike: 'Liked a session comment',
  photoComment: 'Commented on a photo',
};

export type ScorePerson = {
  id: string;
  name: string;
  department: string;
  isSecretariat: boolean;
};

export type ScoreSources = {
  links: { deviceId: string; attendeeId: string }[];
  checkIns: { attendeeId: string; dayId: string; at: string }[];
  /** When each day's first session starts, as an ISO instant. */
  dayStarts: Record<string, string | undefined>;
  feedback: { formId: string; deviceId: string; attendeeId: string | null }[];
  pollVotes: { pollId: string; deviceId: string }[];
  /** Approved photos only, with the event day (YYYY-MM-DD) each was shared on. */
  photos: { id: string; deviceId: string; day?: string }[];
  /** Questions that were not hidden, with their talk. */
  questions: { id: string; deviceId: string; sessionId?: string }[];
  /** Each phone that reacted in each talk, once. */
  reactions?: { sessionId: string; deviceId: string }[];
  /** Approved comments on talks only (not on photos), with their talk. */
  comments?: { id: string; deviceId: string; sessionId?: string }[];
  /**
   * Likes on photos and talk comments, with the day (YYYY-MM-DD) and the
   * phone that made the liked thing, so liking your own does not count.
   */
  likes?: { ref: string; deviceId: string; day: string; ownerDeviceId?: string }[];
  /** Approved comments under photos, with the day each was sent. */
  photoComments?: { id: string; deviceId: string; day: string }[];
  /** Extra points the secretariat gave by hand. */
  bonus?: { attendeeId: string; points: number }[];
};

export type Score = {
  attendeeId: string;
  total: number;
  /** The part of the total the secretariat gave by hand. */
  bonus: number;
  /** How many of each, before multiplying by the points. */
  counts: Record<PointKind, number>;
};

function emptyCounts(): Record<PointKind, number> {
  return {
    joined: 0,
    checkIn: 0,
    onTime: 0,
    feedback: 0,
    poll: 0,
    photo: 0,
    question: 0,
    reaction: 0,
    comment: 0,
    photoLike: 0,
    commentLike: 0,
    photoComment: 0,
  };
}

export function computeScores(sources: ScoreSources): Map<string, Score> {
  const ownerOf = new Map(sources.links.map((l) => [l.deviceId, l.attendeeId]));
  // Distinct things per person and kind, so two phones answering the same
  // poll, or a form sent twice, count once.
  const seen = new Map<string, Map<PointKind, Set<string>>>();

  const add = (attendeeId: string | null | undefined, kind: PointKind, ref: string) => {
    if (!attendeeId) return;
    let kinds = seen.get(attendeeId);
    if (!kinds) {
      kinds = new Map();
      seen.set(attendeeId, kinds);
    }
    let refs = kinds.get(kind);
    if (!refs) {
      refs = new Set();
      kinds.set(kind, refs);
    }
    refs.add(ref);
  };

  for (const link of sources.links) add(link.attendeeId, 'joined', 'phone');

  for (const checkIn of sources.checkIns) {
    add(checkIn.attendeeId, 'checkIn', checkIn.dayId);
    const start = sources.dayStarts[checkIn.dayId];
    if (start && Date.parse(checkIn.at) < Date.parse(start)) {
      add(checkIn.attendeeId, 'onTime', checkIn.dayId);
    }
  }

  for (const entry of sources.feedback) {
    add(entry.attendeeId ?? ownerOf.get(entry.deviceId), 'feedback', entry.formId);
  }
  for (const vote of sources.pollVotes) add(ownerOf.get(vote.deviceId), 'poll', vote.pollId);
  // A photo's reference starts with its day, so the daily limit can be applied below.
  for (const photo of sources.photos) {
    add(ownerOf.get(photo.deviceId), 'photo', `${photo.day ?? 'any'}|${photo.id}`);
  }
  // One per talk: the talk is the reference, so a second question in it adds nothing.
  for (const question of sources.questions) {
    add(ownerOf.get(question.deviceId), 'question', question.sessionId ?? question.id);
  }
  for (const reaction of sources.reactions ?? []) {
    add(ownerOf.get(reaction.deviceId), 'reaction', reaction.sessionId);
  }
  for (const comment of sources.comments ?? []) {
    // Every comment counts, not one per talk (15 Dec).
    add(ownerOf.get(comment.deviceId), 'comment', comment.id);
  }
  // A daily-limited kind's reference starts with its day, so the limit can be applied below.
  for (const like of sources.likes ?? []) {
    const liker = ownerOf.get(like.deviceId);
    if (!liker) continue;
    // Liking your own photo or comment earns nothing.
    const owner = like.ownerDeviceId ? ownerOf.get(like.ownerDeviceId) : undefined;
    if (like.ownerDeviceId === like.deviceId || owner === liker) continue;
    const kind: PointKind = like.ref.startsWith('photo:') ? 'photoLike' : 'commentLike';
    // Once per person per photo or comment, however many phones or days. The
    // day is only part of the reference when a daily limit needs it.
    add(liker, kind, DAILY_LIMITS[kind] ? `${like.day}|${like.ref}` : like.ref);
  }
  for (const c of sources.photoComments ?? []) {
    add(ownerOf.get(c.deviceId), 'photoComment', `${c.day}|${c.id}`);
  }

  const bonusOf = new Map<string, number>();
  for (const b of sources.bonus ?? []) {
    bonusOf.set(b.attendeeId, (bonusOf.get(b.attendeeId) ?? 0) + b.points);
  }

  const scores = new Map<string, Score>();
  // Someone with only a bonus still appears.
  for (const attendeeId of bonusOf.keys())
    if (!seen.has(attendeeId)) seen.set(attendeeId, new Map());
  for (const [attendeeId, kinds] of seen) {
    const counts = emptyCounts();
    let total = 0;
    for (const [kind, refs] of kinds) {
      const limit = DAILY_LIMITS[kind];
      const count = limit ? countedPerDay(refs, limit) : refs.size;
      counts[kind] = count;
      total += count * POINTS[kind];
    }
    const bonus = bonusOf.get(attendeeId) ?? 0;
    scores.set(attendeeId, { attendeeId, total: total + bonus, bonus, counts });
  }
  return scores;
}

/** How many count when only `limit` a day do. Each reference is "day|id". */
function countedPerDay(refs: Set<string>, limit: number): number {
  const perDay = new Map<string, number>();
  for (const ref of refs) {
    const day = ref.slice(0, ref.indexOf('|'));
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
  }
  let total = 0;
  for (const n of perDay.values()) total += Math.min(n, limit);
  return total;
}

export type PersonRow = {
  rank: number;
  attendeeId: string;
  name: string;
  department: string;
  points: number;
};

/**
 * Everyone with points, best first. Equal points share a rank ("1, 2, 2,
 * 4"). The secretariat play too. Someone below zero (points taken away)
 * still shows, at the foot of the list.
 */
export function rankPeople(scores: Map<string, Score>, people: ScorePerson[]): PersonRow[] {
  const rows = people
    .map((p) => ({ person: p, points: scores.get(p.id)?.total ?? 0 }))
    .filter((row) => row.points !== 0)
    .sort((a, b) => b.points - a.points || a.person.name.localeCompare(b.person.name));

  let rank = 0;
  let previous = Number.NaN;
  return rows.map((row, index) => {
    if (row.points !== previous) rank = index + 1;
    previous = row.points;
    return {
      rank,
      attendeeId: row.person.id,
      name: row.person.name,
      department: row.person.department,
      points: row.points,
    };
  });
}

/** Your place, quiz-show style: your points, your rank and who is just above you. */
export type Standing = {
  points: number;
  rank: number;
  /** How many people are on the board. */
  of: number;
  /** The nearest person above you, and how many points behind them you are. */
  ahead: { name: string; gap: number } | null;
  /** True when someone else has the same points as you. */
  tied: boolean;
};

export function standingOf(rows: PersonRow[], meId: string | null | undefined): Standing | null {
  const index = meId ? rows.findIndex((row) => row.attendeeId === meId) : -1;
  const me = rows[index];
  if (!me) return null;
  // Rows are best first, so the nearest higher score is the last one above with more points.
  const above = rows.slice(0, index).filter((row) => row.points > me.points);
  const next = above[above.length - 1];
  return {
    points: me.points,
    rank: me.rank,
    of: rows.length,
    ahead: next ? { name: next.name, gap: next.points - me.points } : null,
    tied: rows.some((row) => row.attendeeId !== me.attendeeId && row.points === me.points),
  };
}

export type LeaderboardView = {
  /** The top places. */
  top: PersonRow[];
  /** You and the people just above and below you, when you are below the top. */
  nearMe: PersonRow[];
  /** True when some places are skipped between the top and your part of the list. */
  gapBeforeMe: boolean;
  /** How many rows the short view leaves out. */
  hidden: number;
};

/**
 * The short leaderboard for a phone: the top ten places, then your own row
 * with the people either side, so nobody scrolls through 80 names to find
 * themselves. A big tie cannot fill the page: the top stops at 15 rows.
 */
export function leaderboardView(
  rows: PersonRow[],
  meId: string | null | undefined,
  { topRanks = 10, around = 2 }: { topRanks?: number; around?: number } = {},
): LeaderboardView {
  const top = rows.filter((row) => row.rank <= topRanks).slice(0, topRanks + 5);
  const meIndex = meId ? rows.findIndex((row) => row.attendeeId === meId) : -1;
  let nearMe: PersonRow[] = [];
  let gapBeforeMe = false;
  if (meIndex >= top.length) {
    const from = Math.max(top.length, meIndex - around);
    nearMe = rows.slice(from, meIndex + around + 1);
    gapBeforeMe = from > top.length;
  }
  return { top, nearMe, gapBeforeMe, hidden: rows.length - top.length - nearMe.length };
}

export type DepartmentRow = {
  rank: number;
  department: string;
  people: number;
  /** Average points per person on the list, so big teams do not win by size. */
  average: number;
  total: number;
};

/** Departments smaller than this are left off: one keen person is not a team. */
export const MIN_DEPARTMENT_SIZE = 3;

export function rankDepartments(
  scores: Map<string, Score>,
  people: ScorePerson[],
  minSize = MIN_DEPARTMENT_SIZE,
): DepartmentRow[] {
  const groups = new Map<string, { people: number; total: number }>();
  for (const person of people) {
    if (!person.department) continue;
    const group = groups.get(person.department) ?? { people: 0, total: 0 };
    group.people += 1;
    group.total += scores.get(person.id)?.total ?? 0;
    groups.set(person.department, group);
  }

  const rows = [...groups.entries()]
    .filter(([, g]) => g.people >= minSize)
    .map(([department, g]) => ({
      department,
      people: g.people,
      total: g.total,
      average: Math.round((g.total / g.people) * 10) / 10,
    }))
    .sort((a, b) => b.average - a.average || a.department.localeCompare(b.department));

  let rank = 0;
  let previous = Number.NaN;
  return rows.map((row, index) => {
    if (row.average !== previous) rank = index + 1;
    previous = row.average;
    return { rank, ...row };
  });
}

/**
 * A shorter name for the projector when full names are hidden: the given
 * names, up to two words, before any "bin", "binti", "a/l" or "a/p".
 * "Aiman Hakim bin Mohd Rafi" becomes "Aiman Hakim".
 */
export function shortName(name: string): string {
  const words = name.trim().split(/\s+/);
  const stop = words.findIndex((w) => /^(bin|binti|bt|b\.|a\/l|a\/p|@)$/i.test(w));
  const given = (stop > 0 ? words.slice(0, stop) : words).slice(0, 2);
  return given.join(' ');
}

/**
 * The people whose name matches what was typed, for "pick your name".
 *
 * Each typed word of three letters or more must be the START of a word in
 * the name ("muh" finds Muhammad, "ham" does not). Few results, and short
 * words are ignored, so the list cannot be walked through two letters at a
 * time to read out every name.
 */
export function findByName<T extends { name: string }>(people: T[], typed: string, limit = 6): T[] {
  const words = typed
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word.length >= 3);
  if (words.length === 0) return [];
  return people
    .filter((p) => {
      const parts = p.name.toLowerCase().split(/[\s'-]+/);
      return words.every((word) => parts.some((part) => part.startsWith(word)));
    })
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, limit);
}

/* ------------------------------------------------------------------- bonus */

/** Where the by-hand bonus points are kept (a settings row holding a list). */
export const BONUS_KEY = 'points.bonus';
export const MAX_BONUS = 100;

/** The suggested amounts on Admin → Points, with when each fits. */
export const BONUS_PRESETS: { points: number; use: string }[] = [
  { points: 5, use: 'Helped out, a small thing' },
  { points: 10, use: 'A good question or answer, a fun moment' },
  { points: 20, use: 'Won a mini game or a challenge' },
  { points: 50, use: 'Top prize: a group or game winner. Use rarely.' },
  { points: -5, use: 'Takes points away: late back to the hall' },
];

export type BonusEntry = {
  id: string;
  attendeeId: string;
  points: number;
  reason: string;
  by: string;
  at: string;
  /** Set when given to many people at once, so the whole group can be taken back. */
  batch?: string;
};

export function parseBonus(raw: string | null): BonusEntry[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter(
      (v): v is BonusEntry =>
        typeof v === 'object' &&
        v !== null &&
        typeof (v as BonusEntry).id === 'string' &&
        typeof (v as BonusEntry).attendeeId === 'string' &&
        Number.isFinite((v as BonusEntry).points),
    );
  } catch {
    return [];
  }
}

/**
 * A whole number from -MAX_BONUS to MAX_BONUS, but not 0, or null. A minus
 * number takes points away (late back to the hall, say).
 */
export function parseBonusPoints(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n !== 0 && Math.abs(n) <= MAX_BONUS ? n : null;
}

/* -------------------------------------------------- bonus for many people */

/** A bonus for many people, waiting for "Yes, give the points". Kept per token. */
export const BULK_PENDING_PREFIX = 'points.bonus.pending.';

export type BulkPending = {
  attendeeIds: string[];
  points: number;
  reason: string;
  /** What was typed but matched nobody, to show before confirming. */
  unmatched: string[];
  /** People left out because they already have a bonus for this same reason. */
  skipped: string[];
  by: string;
  at: string;
};

export function parseBulkPending(raw: string | null): BulkPending | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as BulkPending;
    if (!Array.isArray(v.attendeeIds) || !Number.isFinite(v.points)) return null;
    return {
      attendeeIds: v.attendeeIds.filter((id) => typeof id === 'string'),
      points: v.points,
      reason: typeof v.reason === 'string' ? v.reason : '',
      unmatched: Array.isArray(v.unmatched) ? v.unmatched.map(String) : [],
      skipped: Array.isArray(v.skipped) ? v.skipped.map(String) : [],
      by: typeof v.by === 'string' ? v.by : '',
      at: typeof v.at === 'string' ? v.at : '',
    };
  } catch {
    return null;
  }
}

type BulkPerson = { id: string; name: string; staffNo: string };

const squash = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();
const staffKey = (text: string) => text.toLowerCase().replace(/\s+/g, '');

/**
 * Who a bonus for many people goes to: the people ticked, plus everyone
 * pasted (staff numbers or names, one per line or split by commas or tabs;
 * "Name (STAFFNO)" works too). Each person once, in list order. Pasted text
 * that matches nobody, or a name shared by two people, is reported, not
 * guessed. With a reason, anyone who already has a bonus for that same
 * reason is left out, so pressing twice never pays twice.
 */
export function resolveBulkPeople(input: {
  ticked: string[];
  pasted: string;
  reason: string;
  people: BulkPerson[];
  bonuses: BonusEntry[];
}): { ids: string[]; unmatched: string[]; skipped: string[] } {
  const byId = new Map(input.people.map((p) => [p.id, p]));
  const byStaff = new Map(input.people.map((p) => [staffKey(p.staffNo), p]));
  const byName = new Map<string, BulkPerson[]>();
  for (const p of input.people) {
    const key = squash(p.name);
    byName.set(key, [...(byName.get(key) ?? []), p]);
  }

  const chosen = new Set<string>();
  for (const id of input.ticked) if (byId.has(id)) chosen.add(id);

  const unmatched: string[] = [];
  const tokens = input.pasted
    .split(/[\n\r,;\t]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  for (const token of tokens) {
    const inBrackets = /\(([^()]+)\)\s*$/.exec(token)?.[1];
    const person =
      (inBrackets ? byStaff.get(staffKey(inBrackets)) : undefined) ??
      byStaff.get(staffKey(token)) ??
      (byName.get(squash(token))?.length === 1 ? byName.get(squash(token))![0] : undefined);
    if (person) chosen.add(person.id);
    else unmatched.push(token);
  }

  const reason = squash(input.reason);
  const already = new Set(
    reason
      ? input.bonuses.filter((b) => squash(b.reason ?? '') === reason).map((b) => b.attendeeId)
      : [],
  );
  const ids: string[] = [];
  const skipped: string[] = [];
  for (const p of input.people) {
    if (!chosen.has(p.id)) continue;
    if (already.has(p.id)) skipped.push(p.name);
    else ids.push(p.id);
  }
  return { ids, unmatched: [...new Set(unmatched)], skipped };
}

/* ------------------------------------------------------ freeze the points */

/**
 * Frozen points: everyone's score at the moment the secretariat froze them.
 * While this is set, every page, the projector and the podium show these
 * totals, and nothing done afterwards counts.
 */
export const FREEZE_KEY = 'points.frozen';
/** "1" while attendees cannot see their place (before the podium reveal). */
export const LOCK_KEY = 'points.leaderboardLocked';

export type FrozenPoints = { at: string; by: string; scores: Score[] };

export function parseFrozen(raw: string | null): FrozenPoints | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as FrozenPoints;
    if (!v || typeof v.at !== 'string' || !Array.isArray(v.scores)) return null;
    const scores = v.scores.filter(
      (s): s is Score =>
        typeof s === 'object' &&
        s !== null &&
        typeof s.attendeeId === 'string' &&
        Number.isFinite(s.total),
    );
    return {
      at: v.at,
      by: typeof v.by === 'string' ? v.by : '',
      scores: scores.map((s) => ({
        attendeeId: s.attendeeId,
        total: s.total,
        bonus: Number.isFinite(s.bonus) ? s.bonus : 0,
        counts: { ...emptyCounts(), ...(s.counts ?? {}) },
      })),
    };
  } catch {
    return null;
  }
}

/**
 * The final standings, as revealed at the closing: a copy of the freeze that
 * stays after unfreezing, so the points can count live again while everyone
 * can still see how it ended. Same shape as the freeze.
 */
export const FINAL_KEY = 'points.final';
/** "1" while the leaderboard page shows the final standings to everyone. */
export const FINAL_SHOWN_KEY = 'points.finalShown';

/**
 * A time typed in the event's time zone, "YYYY-MM-DDTHH:MM" with optional
 * ":SS", as an instant. Null when it is not a time.
 */
export function localSecondsToInstant(
  value: string,
  toInstant: (minute: string) => Date | null,
): Date | null {
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (!match) return null;
  const minute = toInstant(match[1] as string);
  if (!minute) return null;
  return new Date(minute.getTime() + Number(match[2] ?? 0) * 1000);
}

/* --------------------------------------------------------- early arrival */

/** Per day, the time before which arriving counts as early: {"day-1":"09:30"}. */
export const EARLY_KEY = 'points.earlyCutoffs';

/** "09:30" (that day's date) or "2027-01-05T09:30" (a date and a time). */
export const EARLY_VALUE = /^(\d{4}-\d{2}-\d{2}T)?([01]\d|2[0-3]):[0-5]\d$/;

/** The cut-off as a local date and time for the day, whichever form it was saved in. */
export function earlyLocalDateTime(dayDate: string, value: string): string {
  return value.includes('T') ? value : `${dayDate}T${value}`;
}

export function parseEarlyCutoffs(raw: string | null): Record<string, string> {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return {};
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).filter(
        ([, v]) => typeof v === 'string' && EARLY_VALUE.test(v),
      ),
    ) as Record<string, string>;
  } catch {
    return {};
  }
}

/** People per page when the leaderboard shows a search or the full list. */
export const BOARD_PAGE_SIZE = 20;

/**
 * The leaderboard narrowed by a name search and a department. Ranks stay
 * the overall ones, so "number 14" means the same thing everywhere.
 */
export function filterBoard<T extends Pick<PersonRow, 'name'> & { department: string }>(
  people: T[],
  options: { query?: string; department?: string; departmentOf?: (d: string) => string },
): T[] {
  const words = (options.query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const department = (options.department ?? '').trim();
  const short = options.departmentOf ?? ((d: string) => d);
  return people.filter((p) => {
    if (department && short(p.department) !== department) return false;
    const name = p.name.toLowerCase();
    return words.every((w) => name.includes(w));
  });
}

/** One page of a list: page 1 is the first; a page past the end shows the last one. */
export function pageOf<T>(
  list: T[],
  page: number,
  size = BOARD_PAGE_SIZE,
): { items: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(list.length / size));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  return { items: list.slice((current - 1) * size, current * size), page: current, pages };
}

/** Short names for the podium's "main contributor" line. */
const SOURCE_LABELS: Partial<Record<PointKind, string>> = {
  photo: 'Photos',
  photoLike: 'Photo likes',
  photoComment: 'Photo comments',
  comment: 'Session comments',
  commentLike: 'Comment likes',
  feedback: 'Feedback',
  poll: 'Polls',
  checkIn: 'Check-ins',
};

/**
 * Where most of someone's points came from, for one short line under their
 * name on the podium: "Photos: 42 (+210)". Null when nothing stands out
 * (only joining or a bonus).
 */
export function mainContributor(
  counts: Partial<Record<PointKind, number>>,
): { label: string; count: number; points: number } | null {
  let best: { label: string; count: number; points: number } | null = null;
  for (const [kind, label] of Object.entries(SOURCE_LABELS) as [PointKind, string][]) {
    const count = counts[kind] ?? 0;
    const points = count * POINTS[kind];
    if (points > 0 && (!best || points > best.points)) best = { label, count, points };
  }
  return best;
}
