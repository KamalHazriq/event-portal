/**
 * Taking part during talks: reaction buttons and a comments wall.
 *
 * Reactions are open while a talk is on (and for a short while after, for
 * the applause). They float up on the projector over whatever it shows.
 * Comments are open any time and wait for the secretariat's approval
 * before anyone sees them; the room can then like them.
 *
 * Pure functions only. See logic.test.ts.
 */
import type { Comment, ReactionKind } from '@/data/types';

export const REACTIONS: { kind: ReactionKind; emoji: string; label: string }[] = [
  { kind: 'clap', emoji: '👏', label: 'Applause' },
  { kind: 'fire', emoji: '🔥', label: 'On fire' },
  { kind: 'idea', emoji: '💡', label: 'Great idea' },
  { kind: 'love', emoji: '❤️', label: 'Love it' },
];

export function isReactionKind(value: unknown): value is ReactionKind {
  return typeof value === 'string' && REACTIONS.some((r) => r.kind === value);
}

export function reactionEmoji(kind: ReactionKind): string {
  return REACTIONS.find((r) => r.kind === kind)?.emoji ?? '👏';
}

/** Minutes after a talk ends that reactions still count, for the applause. */
export const REACTION_GRACE_MINUTES = 10;

/** Open from the start of the talk until a little after it ends, on its day. */
export function reactionsOpen(
  session: { date: string; startMinutes: number; endMinutes: number },
  now: { date: string; minutes: number },
): boolean {
  return (
    now.date === session.date &&
    now.minutes >= session.startMinutes &&
    now.minutes < session.endMinutes + REACTION_GRACE_MINUTES
  );
}

/** How far back the projector looks for reactions to float up. */
export const SCREEN_REACTION_WINDOW_MS = 12_000;

export const MAX_COMMENT = 280;
export const MAX_COMMENT_NAME = 60;

/**
 * Quick starts above the comment box: tapping one fills in the opening words
 * and the person finishes the sentence. Comments that start this way get a
 * small tag on the big screen. Matched on the opening words, so typing them
 * by hand counts too.
 */
export const COMMENT_STARTERS = [
  {
    kind: 'like',
    label: 'I like the fact…',
    text: 'I like the fact that ',
    emoji: '👍',
    name: 'I like',
    match: /^\s*i like\b/i,
  },
  {
    kind: 'wish',
    label: 'I wish…',
    text: 'I wish ',
    emoji: '💭',
    name: 'I wish',
    match: /^\s*i wish\b/i,
  },
  {
    kind: 'wonder',
    label: 'I wonder…',
    text: 'I wonder ',
    emoji: '❓',
    name: 'I wonder',
    match: /^\s*i wonder\b/i,
  },
] as const;

export type CommentStarter = (typeof COMMENT_STARTERS)[number];

/** Which quick start a comment opens with, if any. */
export function commentStarter(text: string): CommentStarter | null {
  return COMMENT_STARTERS.find((s) => s.match.test(text)) ?? null;
}
/** How many comments the projector shows at once. */
export const SCREEN_COMMENTS = 5;

/** Registration, meals, breaks and free time: nothing to react to or comment on. */
export function isInteractiveType(type: string): boolean {
  return !['logistics', 'meal', 'break'].includes(type);
}

/** Whether a session can be reacted to and commented on: not logistics, meals, breaks or a plain session. */
export function isInteractiveSession(session: { type: string; plain?: boolean }): boolean {
  return isInteractiveType(session.type) && session.plain !== true;
}

/** Comments wait for approval only when the secretariat turn that on. Off by default: every comment carries a name. */
export function commentsNeedApproval(stored: string | null): boolean {
  return stored === 'on';
}

export const COMMENT_LAYOUTS = ['list', 'bubbles'] as const;
export type CommentLayout = (typeof COMMENT_LAYOUTS)[number];
export function resolveCommentLayout(stored: string | null): CommentLayout {
  return stored === 'bubbles' ? 'bubbles' : 'list';
}

export const COMMENT_KEYS = {
  /** "on": comments wait for approval. Otherwise they show at once. */
  approval: 'comments.approval',
  /** list or bubbles on the projector. */
  screenLayout: 'comments.screenLayout',
  /** Which talk the projector shows comments for. */
  screenSession: 'comments.screenSession',
  /** "off" stops reactions floating up on the projector. */
  screenReactions: 'reactions.onScreen',
  /** Which page of comments the projector shows, from 0 (the newest). */
  screenPage: 'comments.screenPage',
  /** One comment shown large on the projector, by id. Empty shows the list. */
  screenSpotlight: 'comments.screenSpotlight',
} as const;

/** A saved page number, kept inside the pages that exist. */
export function clampCommentPage(raw: unknown, count: number): number {
  const pages = Math.max(1, Math.ceil(count / SCREEN_COMMENTS));
  const page = Math.floor(Number(raw));
  if (!Number.isFinite(page) || page < 0) return 0;
  return Math.min(page, pages - 1);
}

/**
 * What the projector shows from the approved comments (newest first): one
 * comment large when the secretariat picked one that is still approved,
 * else all of them in the list look (the laptop scrolls them), or one page
 * of them as bubbles.
 */
export function pickScreenComments<T extends { id: string }>(
  list: T[],
  page: unknown,
  spotlight: string | null,
  all = false,
): { shown: T[]; spotlight: boolean; page: number; pages: number } {
  const pages = all ? 1 : Math.max(1, Math.ceil(list.length / SCREEN_COMMENTS));
  const one = spotlight ? list.find((c) => c.id === spotlight) : undefined;
  if (one) return { shown: [one], spotlight: true, page: 0, pages };
  if (all) return { shown: list, spotlight: false, page: 0, pages };
  const at = clampCommentPage(page, list.length);
  return {
    shown: list.slice(at * SCREEN_COMMENTS, (at + 1) * SCREEN_COMMENTS),
    spotlight: false,
    page: at,
    pages,
  };
}

export type CommentProblem = 'empty' | 'too-long';

/**
 * No limit on how many comments a phone posts on a talk: each is small, and
 * the rate limit (LIMITS.comment) stops anyone flooding the wall. A comment
 * that is only a quick start ("I wish ") with nothing after it is empty.
 */
export function validateComment(input: {
  text: string;
}): { ok: true } | { ok: false; problem: CommentProblem } {
  const text = input.text.trim();
  const starter = commentStarter(text);
  const rest = starter ? text.replace(starter.text.trim(), '').trim() : text;
  if (text.length === 0 || rest.length === 0) return { ok: false, problem: 'empty' };
  if (text.length > MAX_COMMENT) return { ok: false, problem: 'too-long' };
  return { ok: true };
}

export const COMMENT_MESSAGES: Record<string, { text: string; good: boolean }> = {
  posted: {
    text: 'Thanks. Your comment is below, waiting for the secretariat to approve it.',
    good: true,
  },
  live: { text: 'Your comment has been posted.', good: true },
  liked: { text: 'Liked.', good: true },
  who: { text: 'Please choose your name first, so your comment carries your name.', good: false },
  already: { text: 'You already liked that one.', good: true },
  empty: { text: 'Finish your sentence first.', good: false },
  'too-long': { text: `Please keep it under ${MAX_COMMENT} characters.`, good: false },
  'slow-down': { text: 'Please wait a moment, then try again.', good: false },
  gone: { text: 'That comment is no longer shown.', good: false },
  closed: { text: 'Comments are not open.', good: false },
};

/** Most liked first, then oldest first so an early comment is not buried by a tie. */
export function rankComments<T extends Pick<Comment, 'likes' | 'createdAt' | 'id'>>(
  list: T[],
): T[] {
  return [...list].sort(
    (a, b) => b.likes - a.likes || a.createdAt.localeCompare(b.createdAt) || (a.id < b.id ? -1 : 1),
  );
}

/** What the room may see: approved only. */
export function publicComments<T extends Pick<Comment, 'status' | 'likes' | 'createdAt' | 'id'>>(
  list: T[],
): T[] {
  return rankComments(list.filter((c) => c.status === 'approved'));
}

/**
 * What the projector shows: approved comments, newest first, so a comment
 * posted now reaches the screen at once instead of waiting behind older ones.
 */
export function screenComments<T extends Pick<Comment, 'status' | 'createdAt' | 'id'>>(
  list: T[],
): T[] {
  return list
    .filter((c) => c.status === 'approved')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || (a.id < b.id ? 1 : -1));
}

export const COMMENT_STATUS_LABEL: Record<Comment['status'], string> = {
  pending: 'Waiting',
  approved: 'Shown',
  hidden: 'Hidden',
};
