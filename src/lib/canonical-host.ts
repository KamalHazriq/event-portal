/**
 * The portal moved from the address Firebase gave it to its own domain.
 * Printed table tents and early links still carry the old address, so a
 * page asked for there is sent on to the same page on the new domain
 * (308, so nothing about the request changes). The event code in a QR link
 * travels with it in the query.
 *
 * /api/* is answered on the old address as before: the scheduled reminder
 * job calls it there, and a page already open on the old address keeps
 * working until it is reloaded. Pure; see canonical-host.test.ts.
 */
export const FIREBASE_HOST = 'portal--powersummit-7d255.asia-southeast1.hosted.app';

/**
 * Some office laptops open the new domain in "browser isolation" (a new
 * domain the company's web filter does not know yet), while the old
 * Firebase address opens normally. Opening /laptop on the old address once
 * sets this cookie, and that browser then stays on the old address. Phones
 * scanning the table tents are still sent on as before.
 */
export const STAY_COOKIE = 'ep-stay';
export const STAY_PATH = '/laptop';
/** Until the day after the event. */
export const STAY_MAX_AGE = 10 * 24 * 60 * 60;

/** Whether the request is on the old Firebase address. */
export function onFirebaseHost(host: string | null): boolean {
  return !!host && host.toLowerCase().split(':')[0] === FIREBASE_HOST;
}

/** The full address to send this request to, or null to answer it here. */
export function movedTo(
  host: string | null,
  pathname: string,
  search: string,
  portalUrl: string | undefined,
  stay = false,
): string | null {
  if (!host || !portalUrl || stay) return null;
  if (!onFirebaseHost(host)) return null;
  if (pathname === '/api' || pathname.startsWith('/api/')) return null;
  let target: URL;
  try {
    target = new URL(portalUrl);
  } catch {
    return null;
  }
  if (target.protocol !== 'https:' || target.host.toLowerCase() === FIREBASE_HOST) return null;
  return `${target.origin}${pathname}${search}`;
}
