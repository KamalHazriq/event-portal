/**
 * The secretariat sign in, for now.
 *
 * Brief Module 6: protected by an admin PIN from an environment variable,
 * temporary until real login exists. This is deliberately small so that
 * swapping it for Entra ID later touches this file and src/lib/auth.ts only.
 *
 * The cookie carries an operator label and an expiry, signed with the PIN.
 * It cannot be forged without knowing the PIN, and it holds no personal data,
 * only a desk label like "desk-1".
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

import { getAdminPin } from './auth';
import { plainText } from './text';

export const ADMIN_COOKIE = 'ep_desk';

/**
 * The shortest a sign in lasts: a full event day. During the run up and
 * the event itself it lasts longer, until the night of the last day (see
 * sessionExpiry), so each phone signs in once for the whole event. Changing
 * the PIN signs every device out at once, for a lost phone.
 */
export const SESSION_HOURS = 14;

/** The longest a sign in can ever last, whatever the event dates. */
export const MAX_SESSION_DAYS = 31;

/**
 * When a sign in made now should end: at the end of the event if that is
 * later than 14 hours from now, but never more than 31 days away.
 */
export function sessionExpiry(now: number, eventEndsAt: number | null): number {
  const minimum = now + SESSION_HOURS * 60 * 60 * 1000;
  const maximum = now + MAX_SESSION_DAYS * 24 * 60 * 60 * 1000;
  if (eventEndsAt === null || !Number.isFinite(eventEndsAt)) return minimum;
  return Math.min(Math.max(minimum, eventEndsAt), maximum);
}

export type AdminSession = {
  /** A desk or operator label such as "desk-1". Never a person's name. */
  operator: string;
  expiresAt: number;
  /**
   * Which "sign in round" this belongs to. "Sign every desk out" starts a new
   * round, so every cookie from an earlier one stops working (see
   * admin-guard.ts). Cookies from before this existed are round 0.
   */
  generation: number;
};

/** The settings key holding the current sign in round. */
export const GENERATION_KEY = 'admin.generation';

function sign(payload: string, pin: string): string {
  return createHmac('sha256', pin).update(payload).digest('base64url');
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/** Builds the cookie value for a signed in operator. */
export function createSessionValue(
  operator: string,
  pin: string,
  now = Date.now(),
  expiresAt = now + SESSION_HOURS * 60 * 60 * 1000,
  generation = 0,
): string {
  const label = normaliseOperator(operator);
  // Round 0 keeps the original shape, so earlier cookies and this one agree.
  const payload = generation > 0 ? `${label}:${expiresAt}:${generation}` : `${label}:${expiresAt}`;
  const encoded = Buffer.from(payload, 'utf8').toString('base64url');
  return `${encoded}.${sign(payload, pin)}`;
}

/**
 * Checks a cookie value. Returns null for anything wrong: a bad signature, a
 * tampered label, an expired session, or no PIN configured at all.
 */
export function readSessionValue(value: string | undefined, now = Date.now()): AdminSession | null {
  if (!value) return null;

  const pin = getAdminPin();
  // No PIN set means the console stays shut, rather than falling open.
  if (!pin) return null;

  const separator = value.lastIndexOf('.');
  if (separator <= 0) return null;

  const encoded = value.slice(0, separator);
  const signature = value.slice(separator + 1);

  let payload: string;
  try {
    payload = Buffer.from(encoded, 'base64url').toString('utf8');
  } catch {
    return null;
  }

  if (!safeEqual(signature, sign(payload, pin))) return null;

  // "desk-1:1797436740000" or, from the second round on, "desk-1:1797436740000:2".
  const parts = payload.split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  const operator = parts[0] ?? '';
  const expiresAt = Number(parts[1]);
  const generation = parts.length === 3 ? Number(parts[2]) : 0;
  if (!operator || !Number.isFinite(expiresAt) || expiresAt <= now) return null;
  if (!Number.isInteger(generation) || generation < 0) return null;

  return { operator, expiresAt, generation };
}

/** Desk labels are short, lower case and carry no personal data. */
export function normaliseOperator(value: string): string {
  const cleaned = plainText(value, 24)
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned.length > 0 ? cleaned : 'desk';
}

export const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  path: '/',
  secure: process.env.NODE_ENV === 'production',
  maxAge: SESSION_HOURS * 60 * 60,
} as const;
