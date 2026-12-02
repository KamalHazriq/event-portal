/**
 * Rate limits that hold across every server copy, for the few that guard
 * against guessing or misuse: the admin PIN, the event code and the lucky
 * draw. The portal can run on up to four copies (apphosting.yaml), and the
 * in-memory limit in rate-limit.ts only counts on the copy that answered, so
 * on its own a guesser would get four times the tries.
 *
 * Counts are kept in the settings store under "ratelimit:<key>", and in
 * memory as well. A request is refused if either says so. If the database
 * cannot be reached, the in-memory count still applies, so a database
 * problem never locks anyone out.
 *
 * Two copies counting at the same moment can miss one count between them.
 * That is fine for slowing down guessing, which is all this is for.
 */
import { getData } from '@/data';
import type { SettingsRepository } from '@/data/adapter';

import { isRateLimited, rateLimit, type RateLimitResult } from './rate-limit';

type Limit = { limit: number; windowMs: number };
type Stored = { count: number; resetAt: number };
type Store = Pick<SettingsRepository, 'get' | 'set' | 'remove'>;

export const SHARED_PREFIX = 'ratelimit:';

/** The shared store, looked up only when used, so a missing database cannot throw early. */
function storeOr(store: Store | undefined): Store {
  return store ?? getData().settings;
}

function parse(raw: string | null): Stored | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<Stored>;
    return typeof value.count === 'number' && typeof value.resetAt === 'number'
      ? { count: value.count, resetAt: value.resetAt }
      : null;
  } catch {
    return null;
  }
}

function verdict(stored: Stored | null, options: Limit, now: number, counted: boolean) {
  if (!stored || stored.resetAt <= now) {
    return { allowed: true, remaining: options.limit, retryAfter: 0 };
  }
  const retryAfter = Math.max(1, Math.ceil((stored.resetAt - now) / 1000));
  // Same edges as rate-limit.ts: counting, the call after the limit fails;
  // only checking, a spent allowance fails.
  const allowed = counted ? stored.count <= options.limit : stored.count < options.limit;
  return { allowed, remaining: Math.max(0, options.limit - stored.count), retryAfter };
}

/** The stricter of two answers. */
function stricter(a: RateLimitResult, b: RateLimitResult): RateLimitResult {
  if (!a.allowed || !b.allowed) {
    return { allowed: false, remaining: 0, retryAfter: Math.max(a.retryAfter, b.retryAfter) };
  }
  return a.remaining <= b.remaining ? a : b;
}

async function bump(store: Store, key: string, options: Limit, now: number): Promise<Stored> {
  const current = parse(await store.get(SHARED_PREFIX + key));
  const next =
    !current || current.resetAt <= now
      ? { count: 1, resetAt: now + options.windowMs }
      : { count: current.count + 1, resetAt: current.resetAt };
  await store.set(SHARED_PREFIX + key, JSON.stringify(next));
  return next;
}

/** Says whether a key is blocked on any server copy, without counting. */
export async function isSharedRateLimited(
  key: string,
  options: Limit,
  now = Date.now(),
  store?: Store,
): Promise<RateLimitResult> {
  const local = isRateLimited(key, options, now);
  if (!local.allowed) return local;
  try {
    return stricter(
      local,
      verdict(parse(await storeOr(store).get(SHARED_PREFIX + key)), options, now, false),
    );
  } catch {
    return local;
  }
}

/** Counts one failure (a wrong PIN, a wrong event code) on every copy. */
export async function countSharedFailure(
  key: string,
  options: Limit,
  now = Date.now(),
  store?: Store,
): Promise<void> {
  rateLimit(key, options, now);
  try {
    await bump(storeOr(store), key, options, now);
  } catch {
    // The database is out of reach: the in-memory count above still holds.
  }
}

/** Counts one attempt and says whether to allow it, across every copy. */
export async function sharedRateLimit(
  key: string,
  options: Limit,
  now = Date.now(),
  store?: Store,
): Promise<RateLimitResult> {
  const local = rateLimit(key, options, now);
  try {
    const stored = await bump(storeOr(store), key, options, now);
    return stricter(local, verdict(stored, options, now, true));
  } catch {
    return local;
  }
}

/**
 * Forgets every shared count. For tests, which otherwise find the counts a
 * previous run left in the same database. Does nothing if the database
 * cannot be reached.
 */
export async function clearSharedRateLimits(
  store?: Pick<SettingsRepository, 'getAll' | 'remove'>,
): Promise<void> {
  try {
    const s = store ?? getData().settings;
    const rows = await s.getAll({ prefix: SHARED_PREFIX });
    await Promise.all(rows.map((row) => s.remove(row.key)));
  } catch {
    // No database: only the in-memory counts exist, and resetRateLimits() clears those.
  }
}
