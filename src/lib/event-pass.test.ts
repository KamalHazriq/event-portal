import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { proxy } from '@/proxy';

import { displayUrl, isOpenPath, PASS_COOKIE, withPass } from './event-pass';
import { digestMatches, passDigest } from './event-pass-server';
import { resetRateLimits } from './rate-limit';
import { clearSharedRateLimits } from './shared-rate-limit';
import { ADMIN_COOKIE, createSessionValue } from './admin-session';

const PASS = 'TESTCODE1';
const request = (path: string, cookie?: string) =>
  new NextRequest(`https://portal.example.com${path}`, {
    headers: cookie ? { cookie: `${PASS_COOKIE}=${cookie}` } : {},
  });

// The guess counts are also kept in the database, so a test never sees the
// counts an earlier run left behind there.
beforeEach(async () => {
  resetRateLimits();
  await clearSharedRateLimits();
});

afterEach(() => {
  resetRateLimits();
  vi.unstubAllEnvs();
});

describe('the event pass gate', () => {
  it('lets everything through when no pass is set', async () => {
    vi.stubEnv('EVENT_PASS', '');
    const response = await proxy(request('/agenda'));
    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it('shows the gate page, at the same address, to a phone without the pass', async () => {
    vi.stubEnv('EVENT_PASS', PASS);
    const response = await proxy(request('/agenda'));
    // A normal page status, so an app on an iPhone home screen shows it.
    expect(response.status).toBe(200);
    expect(response.headers.get('x-middleware-rewrite')).toBe('https://portal.example.com/pass');
  });

  it('answers 401 to API calls without the pass', async () => {
    vi.stubEnv('EVENT_PASS', PASS);
    const response = await proxy(request('/api/headcount'));
    expect(response.status).toBe(401);
    expect(await response.json()).toHaveProperty('error');
  });

  it('takes the right code, remembers it, and drops it from the address', async () => {
    vi.stubEnv('EVENT_PASS', PASS);
    const response = await proxy(request('/poll?pass=TESTCODE1&x=1'));
    expect(response.status).toBe(307);
    // A new phone gives its staff number next, then goes on to the page.
    expect(response.headers.get('location')).toBe(
      'https://portal.example.com/welcome?next=%2Fpoll%3Fx%3D1&from=pass',
    );
    const cookie = response.cookies.get(PASS_COOKIE);
    expect(cookie?.value).toBe(passDigest(PASS));
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.secure).toBe(true);
  });

  it('goes straight to a page that never asks for a name', async () => {
    vi.stubEnv('EVENT_PASS', PASS);
    const response = await proxy(request('/me?pass=TESTCODE1'));
    expect(response.headers.get('location')).toBe('https://portal.example.com/me');
  });

  it('ignores spaces around a typed code', async () => {
    vi.stubEnv('EVENT_PASS', PASS);
    expect((await proxy(request('/?pass=%20TESTCODE1%20'))).status).toBe(307);
  });

  it('says so when the code is wrong', async () => {
    vi.stubEnv('EVENT_PASS', PASS);
    const response = await proxy(request('/?pass=nope'));
    expect(response.headers.get('x-middleware-rewrite')).toContain('/pass?wrong=1');
  });

  it('slows down someone guessing the code, but only that one address', async () => {
    vi.stubEnv('EVENT_PASS', PASS);
    const from = (ip: string, code: string) =>
      new NextRequest(`https://portal.example.com/agenda?pass=${code}`, {
        headers: { 'x-forwarded-for': ip },
      });
    for (let i = 0; i < 30; i += 1) {
      expect(
        (await proxy(from('203.0.113.9', `WRONG${i}`))).headers.get('x-middleware-rewrite'),
      ).toContain('/pass?wrong=1');
    }
    // The next try is refused, even with the right code.
    expect((await proxy(from('203.0.113.9', PASS))).status).toBe(429);
    // Someone else at another address is not affected.
    expect((await proxy(from('198.51.100.4', PASS))).status).toBe(307);
  });

  it('does not count right codes, so one hall on one Wi-Fi never locks itself out', async () => {
    vi.stubEnv('EVENT_PASS', PASS);
    for (let i = 0; i < 60; i += 1) {
      const res = await proxy(
        new NextRequest(`https://portal.example.com/?pass=${PASS}`, {
          headers: { 'x-forwarded-for': '203.0.113.50' },
        }),
      );
      expect(res.status).toBe(307);
    }
  });

  it('never asks the secretariat for the event code', async () => {
    vi.stubEnv('EVENT_PASS', PASS);
    vi.stubEnv('ADMIN_PIN', '739218');
    // The PIN page itself is open.
    expect((await proxy(request('/admin/sign-in'))).headers.get('x-middleware-next')).toBe('1');
    // A signed in desk gets the attendee pages and the APIs without the code.
    const desk = createSessionValue('desk-1', '739218', Date.now() + 60_000);
    const signedIn = new NextRequest('https://portal.example.com/agenda', {
      headers: { cookie: `${ADMIN_COOKIE}=${desk}` },
    });
    expect((await proxy(signedIn)).headers.get('x-middleware-next')).toBe('1');
    // A forged cookie does not.
    const forged = new NextRequest('https://portal.example.com/agenda', {
      headers: { cookie: `${ADMIN_COOKIE}=bogus.value` },
    });
    expect((await proxy(forged)).headers.get('x-middleware-rewrite')).toContain('/pass');
  });

  it('lets a phone with the cookie in', async () => {
    vi.stubEnv('EVENT_PASS', PASS);
    const response = await proxy(request('/agenda', passDigest(PASS)));
    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it('signs everyone out when the pass changes', async () => {
    vi.stubEnv('EVENT_PASS', 'NEWCODE');
    expect(
      (await proxy(request('/agenda', passDigest(PASS)))).headers.get('x-middleware-rewrite'),
    ).toContain('/pass');
  });

  it('never blocks the logo and the page scripts', async () => {
    vi.stubEnv('EVENT_PASS', PASS);
    for (const path of [
      '/branding/d-logo.webp',
      '/fonts/host-grotesk-latin-wght-normal.woff2',
      '/_next/static/chunk.js',
      '/favicon.ico',
      '/admin/app.webmanifest',
      '/reveal/app.webmanifest',
    ]) {
      expect(isOpenPath(path)).toBe(true);
      expect((await proxy(request(path))).headers.get('x-middleware-next')).toBe('1');
    }
    expect(isOpenPath('/admin')).toBe(false);
  });
});

describe('links with the pass', () => {
  it('adds the pass to QR links only when there is one', async () => {
    expect(withPass('https://a.example/poll', 'X1')).toBe('https://a.example/poll?pass=X1');
    expect(withPass('https://a.example/poll', null)).toBe('https://a.example/poll');
  });

  it('prints the address without the pass or https', async () => {
    expect(displayUrl('https://a.example/portal?pass=X1')).toBe('a.example/portal');
    expect(displayUrl('https://a.example/')).toBe('a.example');
  });

  it('compares digests safely', async () => {
    expect(digestMatches(passDigest('a'), passDigest('a'))).toBe(true);
    expect(digestMatches(passDigest('a'), passDigest('b'))).toBe(false);
    expect(digestMatches(undefined, passDigest('a'))).toBe(false);
    expect(digestMatches('short', passDigest('a'))).toBe(false);
  });
});
