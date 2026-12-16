import { describe, expect, it } from 'vitest';

import { kioskBlocks, kioskLockRequested, needsAdmin } from './kiosk';

describe('kioskBlocks', () => {
  it('keeps a locked device out of the admin pages, except signing in', () => {
    expect(kioskBlocks('/admin', true)).toBe(true);
    expect(kioskBlocks('/admin/attendees', true)).toBe(true);
    expect(kioskBlocks('/admin/sign-in', true)).toBe(false);
    expect(kioskBlocks('/kiosk', true)).toBe(false);
    expect(kioskBlocks('/api/check-in', true)).toBe(false);
    expect(kioskBlocks('/administrator', true)).toBe(false);
    expect(kioskBlocks('/admin', false)).toBe(false);
  });
});

describe('kioskLockRequested', () => {
  it('locks only when asked, so previewing the kiosk is safe', () => {
    expect(kioskLockRequested('/kiosk', new URLSearchParams('lock=1'))).toBe(true);
    expect(kioskLockRequested('/kiosk', new URLSearchParams(''))).toBe(false);
    expect(kioskLockRequested('/kiosk', new URLSearchParams('lock=0'))).toBe(false);
    expect(kioskLockRequested('/admin', new URLSearchParams('lock=1'))).toBe(false);
    expect(kioskLockRequested('/reveal', new URLSearchParams('lock=1'))).toBe(true);
    expect(kioskLockRequested('/reveal', new URLSearchParams(''))).toBe(false);
  });
});

describe('needsAdmin', () => {
  it('covers the secretariat pages, not their sign in or app manifest', () => {
    for (const p of ['/admin', '/admin/desk', '/screen', '/screen/welcome', '/kiosk', '/guide']) {
      expect(needsAdmin(p), p).toBe(true);
    }
    for (const p of [
      '/admin/sign-in',
      '/admin/app.webmanifest',
      '/screen/app.webmanifest',
      '/reveal/app.webmanifest',
      '/',
      '/agenda',
    ]) {
      expect(needsAdmin(p), p).toBe(false);
    }
  });
});
