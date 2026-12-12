/**
 * Server errors, kept small and safe to show the secretariat.
 *
 * Every error is written to the server log as one JSON line with
 * severity ERROR, which Google Cloud Logging reads, so an alert there can
 * email the organisers. A short list of recent errors is also kept in the
 * database, so the Overview page can say "2 server errors in the last
 * hour" without anyone opening Google Cloud.
 *
 * Nothing personal is kept: no headers or cookies, no query string, and
 * long ids in the path (check-in links, tokens) are masked.
 */

export const ERROR_LOG_KEY = 'errors.log';
/** How many recent errors the database keeps. */
export const MAX_ERRORS = 30;
/** The same error on the same page within this time is counted, not stored again. */
export const REPEAT_WINDOW_MS = 60_000;
export const MAX_MESSAGE = 300;

export type ErrorRecord = {
  /** ISO time of the first time it happened in this run of repeats. */
  at: string;
  /** ISO time of the latest repeat. */
  last: string;
  /** How many times, counting repeats within REPEAT_WINDOW_MS of each other. */
  count: number;
  /** The route file, such as /session/[id], or the masked path. */
  page: string;
  method: string;
  /** render, route, action or proxy. */
  kind: string;
  message: string;
  digest?: string;
};

/** Errors Next.js uses for control flow (not found, redirect): not real errors. */
export function isControlFlow(err: unknown): boolean {
  const digest =
    typeof err === 'object' && err !== null && 'digest' in err ? String(err.digest) : '';
  return /^(NEXT_REDIRECT|NEXT_NOT_FOUND|NEXT_HTTP_ERROR_FALLBACK|DYNAMIC_SERVER_USAGE|BAILOUT_TO_CLIENT_SIDE_RENDERING)/.test(
    digest,
  );
}

/** The path without its query, with long ids masked. */
export function maskPath(path: string): string {
  const bare = (path.split(/[?#]/)[0] ?? '/') || '/';
  return bare
    .split('/')
    .map((part) => (/^[A-Za-z0-9_-]{16,}$/.test(part) ? ':id' : part))
    .join('/')
    .slice(0, 200);
}

/** A one-line message: no newlines, capped, with long tokens masked. */
export function cleanMessage(message: string): string {
  return message
    .replace(/\s+/g, ' ')
    .replace(/[A-Za-z0-9_-]{32,}/g, '…')
    .trim()
    .slice(0, MAX_MESSAGE);
}

export function toErrorRecord(
  err: unknown,
  request: { path: string; method: string },
  context: { routePath?: string; routeType?: string },
  now: Date,
): ErrorRecord {
  const raw = err instanceof Error ? err.message : String(err);
  const digest =
    typeof err === 'object' && err !== null && 'digest' in err ? String(err.digest) : undefined;
  const at = now.toISOString();
  return {
    at,
    last: at,
    count: 1,
    page: context.routePath || maskPath(request.path),
    method: request.method,
    kind: context.routeType ?? 'render',
    message: cleanMessage(raw) || 'Unknown error',
    ...(digest ? { digest: digest.slice(0, 40) } : {}),
  };
}

/** The log line Google Cloud Logging turns into an ERROR entry. */
export function logLine(record: ErrorRecord): string {
  return JSON.stringify({
    severity: 'ERROR',
    message: `Server error on ${record.page}: ${record.message}`,
    // Filter on this in Cloud Logging to build the alert.
    alert: 'portal-server-error',
    page: record.page,
    method: record.method,
    kind: record.kind,
    ...(record.digest ? { digest: record.digest } : {}),
  });
}

export function parseErrorLog(stored: string | null): ErrorRecord[] {
  if (!stored) return [];
  try {
    const list = JSON.parse(stored) as unknown;
    if (!Array.isArray(list)) return [];
    return list.filter(
      (e): e is ErrorRecord =>
        typeof e === 'object' &&
        e !== null &&
        typeof (e as ErrorRecord).at === 'string' &&
        typeof (e as ErrorRecord).message === 'string' &&
        typeof (e as ErrorRecord).page === 'string',
    );
  } catch {
    return [];
  }
}

const sameError = (a: ErrorRecord, b: ErrorRecord) =>
  a.page === b.page && a.message === b.message && a.kind === b.kind;

/**
 * Adds an error, newest first. A repeat of the newest matching error within
 * REPEAT_WINDOW_MS bumps its count instead of adding a row.
 */
export function addError(list: ErrorRecord[], record: ErrorRecord): ErrorRecord[] {
  const index = list.findIndex((e) => sameError(e, record));
  const match = index >= 0 ? list[index] : undefined;
  if (match && Date.parse(record.at) - Date.parse(match.last) <= REPEAT_WINDOW_MS) {
    const bumped = { ...match, last: record.at, count: match.count + record.count };
    return [bumped, ...list.filter((_, i) => i !== index)].slice(0, MAX_ERRORS);
  }
  return [record, ...list].slice(0, MAX_ERRORS);
}

/** How many errors happened (counting repeats) since a time. */
export function errorsSince(list: ErrorRecord[], since: Date): number {
  const from = since.getTime();
  return list.filter((e) => Date.parse(e.last) >= from).reduce((sum, e) => sum + e.count, 0);
}

/**
 * Whether this server copy should write to the database now. A burst of the
 * same error writes once a minute at most, so a broken page cannot flood
 * the database it may be failing on.
 */
export function shouldStore(
  lastWrites: Map<string, number>,
  record: ErrorRecord,
  nowMs: number,
): boolean {
  const key = `${record.kind} ${record.page} ${record.message}`;
  const last = lastWrites.get(key);
  if (last !== undefined && nowMs - last < REPEAT_WINDOW_MS) return false;
  lastWrites.set(key, nowMs);
  // Keep the map small on a long-running server.
  if (lastWrites.size > 200) {
    for (const [k, t] of lastWrites) if (nowMs - t >= REPEAT_WINDOW_MS) lastWrites.delete(k);
  }
  return true;
}
