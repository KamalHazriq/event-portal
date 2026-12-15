/**
 * Runs before every request. Its one job is the event pass: when EVENT_PASS
 * is set, only phones that have scanned the event QR (or typed its code)
 * get in. See src/lib/event-pass.ts.
 *
 * With no EVENT_PASS, as in local work and the tests, it lets everything
 * through. The admin PIN still guards the secretariat pages either way.
 *
 * It sends pages on the old Firebase address to the portal's own domain
 * (src/lib/canonical-host.ts).
 *
 * It also keeps a tablet locked to the self check in kiosk away from the
 * secretariat pages unless the PIN is entered (src/lib/kiosk.ts).
 */
import { NextResponse, type NextRequest } from 'next/server';

import {
  movedTo,
  onFirebaseHost,
  STAY_COOKIE,
  STAY_MAX_AGE,
  STAY_PATH,
} from '@/lib/canonical-host';
import { asksName } from '@/modules/identity/logic';
import { isOpenPath, PASS_COOKIE, PASS_COOKIE_MAX_AGE, PASS_PARAM } from '@/lib/event-pass';
import { digestMatches, eventPass, passDigest } from '@/lib/event-pass-server';
import { ADMIN_COOKIE, readSessionValue } from '@/lib/admin-session';
import { KIOSK_COOKIE, kioskBlocks, kioskLockRequested, needsAdmin } from '@/lib/kiosk';
import { LIMITS } from '@/lib/rate-limit';
import { countSharedFailure, isSharedRateLimited } from '@/lib/shared-rate-limit';

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');

  // An office laptop whose web filter isolates the new domain opens /laptop
  // on the old address once, and stays there (src/lib/canonical-host.ts).
  if (pathname === STAY_PATH) {
    const home = request.nextUrl.clone();
    home.pathname = '/';
    home.search = '';
    const response = NextResponse.redirect(home);
    if (onFirebaseHost(host)) {
      response.cookies.set(STAY_COOKIE, '1', {
        httpOnly: true,
        secure: request.nextUrl.protocol === 'https:',
        sameSite: 'lax',
        path: '/',
        maxAge: STAY_MAX_AGE,
      });
    }
    return response;
  }

  // The old Firebase address sends pages on to the portal's own domain.
  const moved = movedTo(
    host,
    pathname,
    request.nextUrl.search,
    process.env.PORTAL_URL,
    request.cookies.has(STAY_COOKIE),
  );
  if (moved) return NextResponse.redirect(moved, 308);

  // A tablet locked to the self check in kiosk has to enter the PIN to reach
  // the secretariat pages: the sign in page says why, and unlocks it.
  if (kioskBlocks(pathname, request.cookies.has(KIOSK_COOKIE))) {
    const url = request.nextUrl.clone();
    url.pathname = '/admin/sign-in';
    url.search = '';
    return NextResponse.redirect(url);
  }

  // The secretariat pages, checked here before anything is built: the sign
  // in cookie must be genuine and in date. (The page still checks it fully.)
  // Doing it here lets those pages show a loading screen the moment a tab is
  // tapped, while a stranger still gets a plain redirect to the PIN.
  if (needsAdmin(pathname) && !readSessionValue(request.cookies.get(ADMIN_COOKIE)?.value)) {
    const url = request.nextUrl.clone();
    url.pathname = '/admin/sign-in';
    url.search = `?next=${encodeURIComponent(pathname + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }

  const response = await passGate(request);
  // The pretend time in the address, passed on so layouts can follow it too.
  // Only read where test mode and the override allow (src/lib/test-clock-server.ts).
  const now = request.nextUrl.searchParams.get('now');
  if (
    now &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(now) &&
    response.headers.get('x-middleware-next')
  ) {
    const forwarded = new Headers(request.headers);
    forwarded.set('x-ep-now', now);
    const next = NextResponse.next({ request: { headers: forwarded } });
    response.cookies.getAll().forEach((c) => next.cookies.set(c));
    return withKiosk(request, next);
  }
  return withKiosk(request, response);
}

function withKiosk(request: NextRequest, response: NextResponse): NextResponse {
  const { pathname } = request.nextUrl;
  // Only /kiosk?lock=1 or /reveal?lock=1 locks; the plain pages are a preview.
  // A background prefetch never locks: only a real visit does.
  const prefetch =
    request.headers.has('next-router-prefetch') ||
    request.headers.get('purpose') === 'prefetch' ||
    (request.headers.get('sec-purpose') ?? '').includes('prefetch');
  if (!prefetch && kioskLockRequested(pathname, request.nextUrl.searchParams)) {
    response.cookies.set(KIOSK_COOKIE, '1', {
      httpOnly: true,
      secure: request.nextUrl.protocol === 'https:',
      sameSite: 'lax',
      path: '/',
      maxAge: 4 * 24 * 60 * 60,
    });
  }
  return response;
}

async function passGate(request: NextRequest) {
  const pass = eventPass();
  if (!pass) return NextResponse.next();

  const { pathname, searchParams } = request.nextUrl;
  if (isOpenPath(pathname)) return NextResponse.next();
  // The secretariat never need the event code: their pages ask for the PIN,
  // and a signed in desk (with a genuine, in date cookie) gets everything.
  if (
    pathname === '/admin/sign-in' ||
    pathname === '/api/admin/sign-in' ||
    readSessionValue(request.cookies.get(ADMIN_COOKIE)?.value)
  ) {
    return NextResponse.next();
  }

  const expected = passDigest(pass);
  const offered = searchParams.get(PASS_PARAM);

  if (offered !== null) {
    // Guessing the code is slowed down. Only wrong guesses count, so a hall of
    // people on one hotel Wi-Fi, all typing it right, never lock each other out.
    const caller =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      'local';
    const key = `pass:${caller}`;
    // Counted on every server copy, so more copies never mean more guesses.
    if (!(await isSharedRateLimited(key, LIMITS.passGuess)).allowed) {
      return new NextResponse('Too many tries. Wait a few minutes, then try again.', {
        status: 429,
        headers: { 'Retry-After': '300' },
      });
    }
    if (digestMatches(passDigest(offered.trim()), expected)) {
      // Into the page they asked for, with the code out of the address bar
      // so it is not shared by accident with a screenshot.
      const clean = request.nextUrl.clone();
      clean.searchParams.delete(PASS_PARAM);
      // A new phone says who it is next (the staff number), before any other
      // page loads. The Welcome page goes straight on if it is already known
      // or the question is switched off.
      if (asksName(clean.pathname)) {
        const wanted = clean.pathname + clean.search;
        clean.pathname = '/welcome';
        clean.search = `?next=${encodeURIComponent(wanted)}&from=pass`;
      }
      const response = NextResponse.redirect(clean);
      response.cookies.set(PASS_COOKIE, expected, {
        httpOnly: true,
        secure: request.nextUrl.protocol === 'https:',
        sameSite: 'lax',
        path: '/',
        maxAge: PASS_COOKIE_MAX_AGE,
      });
      return response;
    }
    await countSharedFailure(key, LIMITS.passGuess);
    return gate(request, true);
  }

  if (digestMatches(request.cookies.get(PASS_COOKIE)?.value, expected)) {
    return NextResponse.next();
  }
  return gate(request, false);
}

function gate(request: NextRequest, wrong: boolean) {
  if (request.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json(
      { error: 'This portal is for event participants only.' },
      { status: 401 },
    );
  }
  // A rewrite, not a redirect: the address stays the one they asked for, so
  // typing the code on the gate page brings them back to it.
  const url = request.nextUrl.clone();
  url.pathname = '/pass';
  url.search = wrong ? '?wrong=1' : '';
  // A 200, not a 401: an app on an iPhone home screen can show a blank page
  // for an error status, and this page is a normal page asking for the code.
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image).*)'],
};
