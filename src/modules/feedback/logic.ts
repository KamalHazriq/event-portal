/**
 * Module 5 logic: which feedback forms exist, who may be named on them, and
 * what counts as a valid answer.
 *
 * Pure functions only, so the rules can be tested without a database or a
 * browser. See logic.test.ts.
 */
import type { AnonymityMode } from '@/data/types';
import type { EventConfig } from '@/lib/event-schema';
import { multilineText, plainText } from '@/lib/text';

/** The whole event form, as opposed to a single session. */
export const EVENT_FORM_ID = 'event-final';
/** When the secretariat last opened the final feedback, for the Overview page. */
export const FINAL_OPENED_KEY = 'feedback.final.openedAt';

/** The nicer looking path. The stored id stays EVENT_FORM_ID. */
export const EVENT_FORM_SLUG = 'event';

export const ANONYMITY_MODES = ['anonymous', 'named', 'optional'] as const;

export const DEFAULT_ANONYMITY: AnonymityMode = 'optional';

export const MAX_COMMENT = 600;
export const MAX_NAME = 80;

/* --------------------------------------------------------------- settings */

/**
 * Settings live in the data adapter rather than in config/event.json,
 * because an admin changes them during the event and the config file is
 * version controlled.
 */
export const SETTING_KEYS = {
  anonymityDefault: 'feedback.anonymity.default',
  anonymityFor: (formId: string) => `feedback.anonymity.${formId}`,
  openFor: (formId: string) => `feedback.open.${formId}`,
  /** The team photo on the thank-you screen of the whole-summit form: an /files/ link. */
  thanksPhoto: 'feedback.thanksPhoto',
} as const;

export function isAnonymityMode(value: unknown): value is AnonymityMode {
  return typeof value === 'string' && (ANONYMITY_MODES as readonly string[]).includes(value);
}

/**
 * Which anonymity rule applies: the form's own setting, else the event wide
 * default, else "optional".
 */
export function resolveAnonymity(
  formOverride: string | null,
  eventDefault: string | null,
): AnonymityMode {
  if (isAnonymityMode(formOverride)) return formOverride;
  if (isAnonymityMode(eventDefault)) return eventDefault;
  return DEFAULT_ANONYMITY;
}

/**
 * Session forms are open unless an admin has closed them. The whole-summit
 * form is the other way round: closed until the secretariat opens it (the
 * button on the Overview page), so nobody fills it in before the closing.
 */
export function isFormOpen(setting: string | null, formId?: string): boolean {
  if (formId === EVENT_FORM_ID) return setting === 'open';
  return setting !== 'closed';
}

export function anonymityLabel(mode: AnonymityMode): string {
  switch (mode) {
    case 'anonymous':
      return 'Anonymous, no names collected';
    case 'named':
      return 'Names required';
    case 'optional':
      return 'Name optional';
    default: {
      const unreachable: never = mode;
      return String(unreachable);
    }
  }
}

/* ------------------------------------------------------------------ forms */

export type FeedbackFormKind = 'session' | 'event';

export type FeedbackForm = {
  /** The id answers are stored against. */
  id: string;
  /** The path segment under /feedback. */
  slug: string;
  kind: FeedbackFormKind;
  title: string;
  /** Shown under the title, for example "Day 2, 9:00 am to 10:00 am". */
  context: string;
};

/** Turns a URL segment back into a stored form id. */
export function formIdFromSlug(slug: string): string {
  return slug === EVENT_FORM_SLUG ? EVENT_FORM_ID : slug;
}

export function slugForFormId(formId: string): string {
  return formId === EVENT_FORM_ID ? EVENT_FORM_SLUG : formId;
}

/**
 * Every form this event has: one per session that asks for feedback, plus
 * the final event form.
 */
export function feedbackForms(config: EventConfig): FeedbackForm[] {
  const forms: FeedbackForm[] = [];

  for (const day of config.days) {
    for (const session of day.sessions) {
      if (!session.feedbackEnabled || session.hidden) continue;
      forms.push({
        id: session.id,
        slug: session.id,
        kind: 'session',
        title: session.title,
        context: `${day.label}, ${session.start} to ${session.end}`,
      });
    }
  }

  forms.push({
    id: EVENT_FORM_ID,
    slug: EVENT_FORM_SLUG,
    kind: 'event',
    title: `About ${config.event.shortName}`,
    context: 'The whole event',
  });

  return forms;
}

/**
 * The sessions offered for "which session was the most useful?" on the final
 * form: the ones that ask for feedback, which is the real programme. Meals,
 * registration and breaks are left out, since nobody means those.
 */
export function bestSessionChoices(
  config: EventConfig,
): { id: string; title: string; day: string }[] {
  return config.days.flatMap((day) =>
    day.sessions
      .filter((session) => session.feedbackEnabled && !session.hidden)
      .map((session) => ({ id: session.id, title: session.title, day: day.label })),
  );
}

export function findFeedbackForm(config: EventConfig, formId: string): FeedbackForm | null {
  return feedbackForms(config).find((form) => form.id === formId) ?? null;
}

/* --------------------------------------------- the longer whole-event form */

/**
 * The star questions under "Overall" on the whole-event form, all required
 * (16 Dec). The networking question and "would you recommend" were taken off
 * the form; earlier answers to them stay in the report.
 */
export const EVENT_RATINGS = [
  { key: 'relevance', label: 'How useful was the content for your work?' },
  { key: 'organisation', label: 'How well was the summit organised?' },
  { key: 'venue', label: 'How were the venue, food and facilities?' },
] as const;

/** No longer asked. Kept so earlier answers still show on the secretariat page. */
export const EVENT_RECOMMEND = [
  { value: 'yes', label: 'Yes, definitely' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'no', label: 'No' },
] as const;

/** The written questions on the whole-event form, in order. All optional. */
export const EVENT_TEXTS = [
  { key: 'wentWell', label: 'What went well?' },
  { key: 'improve', label: 'What can be improved?' },
  { key: 'nextTopic', label: 'What should we cover next time?' },
  { key: 'memories', label: 'Share your special memories from the summit' },
  { key: 'comment', label: 'Any other comments?' },
] as const;

/* ------------------------------------------------------------- validation */

export type SubmissionInput = {
  rating: unknown;
  comment: unknown;
  /** Event form only. */
  bestSessionId?: unknown;
  improve?: unknown;
  name: unknown;
  /** Whole-event form only: the extra questions, by key. */
  extras?: Record<string, unknown>;
};

export type SubmissionProblem =
  | 'rating-missing'
  | 'rating-invalid'
  | 'name-missing'
  | 'comment-too-long'
  | 'ratings-missing'
  | 'day-missing'
  | 'session-missing';

export type ValidatedSubmission = {
  rating: number;
  answers: Record<string, string>;
  displayName: string;
};

/** A star rating has to be a whole number from 1 to 5. */
export function parseRating(value: unknown): number | null {
  const text = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  if (!/^[1-5]$/.test(text.trim())) return null;
  return Number(text.trim());
}

/**
 * Checks one submission.
 *
 * Returns either the cleaned answers or the list of problems, so the page can
 * say exactly what is missing without a round trip per field.
 */
export function validateSubmission(
  form: FeedbackForm,
  mode: AnonymityMode,
  input: SubmissionInput,
  knownSessionIds: Set<string> = new Set(),
): { ok: true; value: ValidatedSubmission } | { ok: false; problems: SubmissionProblem[] } {
  const problems: SubmissionProblem[] = [];

  const rating = parseRating(input.rating);
  if (rating === null) {
    const given = typeof input.rating === 'string' ? input.rating.trim() : '';
    problems.push(given.length === 0 ? 'rating-missing' : 'rating-invalid');
  }

  // Anonymous forms ignore a name even if one is posted.
  const rawName = mode === 'anonymous' ? '' : plainText(input.name, MAX_NAME);
  if (mode === 'named' && rawName.length === 0) problems.push('name-missing');

  const comment = multilineText(input.comment, MAX_COMMENT + 1);
  if (comment.length > MAX_COMMENT) problems.push('comment-too-long');

  const answers: Record<string, string> = {};
  if (comment.length > 0) answers.comment = comment.slice(0, MAX_COMMENT);

  if (form.kind === 'event') {
    const extras = input.extras ?? {};
    // Every star question is required, like the overall one.
    for (const q of EVENT_RATINGS) {
      const value = parseRating(extras[q.key]);
      if (value === null) problems.push('ratings-missing');
      else answers[q.key] = String(value);
    }
    const bestDay = plainText(extras.bestDay, 64);
    if (bestDay.length === 0) problems.push('day-missing');
    else answers.bestDay = bestDay;
    // Only a session that exists, so the report cannot point at nothing.
    const best = plainText(input.bestSessionId, 64);
    if (best.length > 0 && knownSessionIds.has(best)) answers.bestSessionId = best;
    else problems.push('session-missing');

    // The written answers. "comment" was read above; "improve" comes in on its own.
    const texts: Record<string, unknown> = { ...extras, improve: input.improve };
    for (const q of EVENT_TEXTS) {
      if (q.key === 'comment') continue;
      const text = multilineText(texts[q.key], MAX_COMMENT + 1);
      if (text.length > MAX_COMMENT) problems.push('comment-too-long');
      if (text.length > 0) answers[q.key] = text.slice(0, MAX_COMMENT);
    }
  }

  if (problems.length > 0) return { ok: false, problems: [...new Set(problems)] };

  return {
    ok: true,
    value: { rating: rating as number, answers, displayName: rawName },
  };
}

export function problemMessage(problem: SubmissionProblem): string {
  switch (problem) {
    case 'rating-missing':
      return 'Please choose a rating from 1 to 5 stars.';
    case 'rating-invalid':
      return 'That rating was not one of the five options.';
    case 'name-missing':
      return 'This form asks for your name.';
    case 'comment-too-long':
      return `Please keep each comment under ${MAX_COMMENT} characters.`;
    case 'ratings-missing':
      return 'Please give stars for every rating question.';
    case 'day-missing':
      return 'Please pick the day you liked most.';
    case 'session-missing':
      return 'Please pick the session that was most useful.';
    default: {
      const unreachable: never = problem;
      return String(unreachable);
    }
  }
}

/* ---------------------------------------------------------------- results */

export type RatingCounts = Record<1 | 2 | 3 | 4 | 5, number>;

/** "4.2 out of 5", or "no ratings yet". */
export function formatAverage(average: number | null): string {
  if (average === null) return 'no ratings yet';
  return `${average.toFixed(1)} out of 5`;
}

/**
 * How wide each bar should be, as a percentage of the most common rating.
 * Scaling to the biggest bar rather than the total keeps a small sample
 * readable.
 */
export function ratingBarWidths(counts: RatingCounts): Record<1 | 2 | 3 | 4 | 5, number> {
  const values = [counts[1], counts[2], counts[3], counts[4], counts[5]];
  const largest = Math.max(...values);
  const scale = (value: number) => (largest === 0 ? 0 : Math.round((value / largest) * 100));
  return {
    1: scale(counts[1]),
    2: scale(counts[2]),
    3: scale(counts[3]),
    4: scale(counts[4]),
    5: scale(counts[5]),
  };
}

/** Counts how often each session was picked as the best one. */
export function tallyBestSessions(
  entries: { answers: Record<string, string> }[],
): { sessionId: string; votes: number }[] {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const best = entry.answers.bestSessionId;
    if (!best) continue;
    counts.set(best, (counts.get(best) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([sessionId, votes]) => ({ sessionId, votes }))
    .sort((a, b) => b.votes - a.votes || a.sessionId.localeCompare(b.sessionId));
}

/** How long after a talk ends Home keeps offering to rate it. */
export const RATE_WINDOW_MINUTES = 120;

/**
 * The talk that ended most recently today, within RATE_WINDOW_MINUTES, that
 * asks for feedback. Home offers it as "Rate this talk". Null when none.
 */
export function talkToRate<
  S extends { feedbackEnabled: boolean; hidden?: boolean; endMinutes: number },
>(sessions: S[], nowMinutes: number): S | null {
  let best: S | null = null;
  for (const s of sessions) {
    if (!s.feedbackEnabled || s.hidden) continue;
    if (nowMinutes < s.endMinutes || nowMinutes >= s.endMinutes + RATE_WINDOW_MINUTES) continue;
    if (!best || s.endMinutes > best.endMinutes) best = s;
  }
  return best;
}
