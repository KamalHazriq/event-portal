/**
 * Server side checks for the secretariat pages.
 *
 * The Next.js docs are explicit that a proxy (what used to be middleware) is
 * not a security boundary on its own, because a matcher change or a moved
 * route can silently drop its cover. So every admin page and every write
 * endpoint calls one of these directly.
 */
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { getData } from '@/data';

import { ADMIN_COOKIE, GENERATION_KEY, readSessionValue, type AdminSession } from './admin-session';

/**
 * Notes that a desk has a page open, for the "who is signed in" list. At most
 * one write per desk and page every 20 seconds, and never allowed to break
 * the page it is called from.
 */
const lastNoted = new Map<string, number>();

async function notePresence(operator: string, page: string): Promise<void> {
  const key = `${operator}:${page}`;
  const now = Date.now();
  if (now - (lastNoted.get(key) ?? 0) < 20_000) return;
  if (lastNoted.size > 200) lastNoted.clear();
  lastNoted.set(key, now);
  try {
    await getData().activity.touch(operator, page);
  } catch {
    // Presence is a convenience. A page must still load without it.
  }
}

/**
 * The current sign in round: 0 until someone presses "Sign every desk out".
 * Null when the database could not be asked (waking up, a dropped
 * connection): callers must not treat that as round 0, or everyone is
 * signed out by a blip.
 */
export async function currentGenerationOrNull(): Promise<number | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const stored = Number(await getData().settings.get(GENERATION_KEY));
      return Number.isInteger(stored) && stored > 0 ? stored : 0;
    } catch {
      // Try once more, then give up without guessing.
    }
  }
  return null;
}

/** For signing in: the round, asking again if the database is slow to answer. */
export async function currentGeneration(): Promise<number> {
  return (await currentGenerationOrNull()) ?? 0;
}

/** Returns the signed in operator, or null. Never throws. */
export async function getAdminSession(): Promise<AdminSession | null> {
  const store = await cookies();
  const session = readSessionValue(store.get(ADMIN_COOKIE)?.value);
  if (!session) return null;
  // A cookie from before the last "Sign every desk out" is no longer good. If the
  // round cannot be read right now, the signed, unexpired cookie is trusted.
  const round = await currentGenerationOrNull();
  return round === null || session.generation === round ? session : null;
}

/**
 * For pages. Sends anyone without a session to the PIN screen, remembering
 * where they were heading so they land back there.
 */
export async function requireAdmin(returnTo: string): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) {
    redirect(`/admin/sign-in?next=${encodeURIComponent(returnTo)}`);
  }
  await notePresence(session.operator, returnTo);
  return session;
}

/** For route handlers, which answer with a status rather than a redirect. */
export async function requireAdminApi(): Promise<
  { ok: true; session: AdminSession } | { ok: false; response: Response }
> {
  const session = await getAdminSession();
  if (!session) {
    return {
      ok: false,
      response: Response.json(
        { outcome: 'error', message: 'Sign in at the desk first.' },
        { status: 401 },
      ),
    };
  }
  return { ok: true, session };
}
