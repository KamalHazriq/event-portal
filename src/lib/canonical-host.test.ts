import { describe, expect, it } from 'vitest';

import { FIREBASE_HOST, movedTo, onFirebaseHost } from './canonical-host';

const NEW = 'https://powersummit.my';

describe('movedTo', () => {
  it('sends a page on the old address to the same page on the new domain', () => {
    expect(movedTo(FIREBASE_HOST, '/', '?k=abc', NEW)).toBe('https://powersummit.my/?k=abc');
    expect(movedTo(FIREBASE_HOST, '/session/d1-panel', '', NEW)).toBe(
      'https://powersummit.my/session/d1-panel',
    );
  });

  it('leaves the API on the old address alone, for the reminder job', () => {
    expect(movedTo(FIREBASE_HOST, '/api/cron/reminders', '', NEW)).toBeNull();
    expect(movedTo(FIREBASE_HOST, '/api/health', '', NEW)).toBeNull();
  });

  it('does nothing on the new domain, locally, or before the move', () => {
    expect(movedTo('powersummit.my', '/', '', NEW)).toBeNull();
    expect(movedTo('localhost:3000', '/', '', NEW)).toBeNull();
    expect(movedTo(FIREBASE_HOST, '/', '', undefined)).toBeNull();
    expect(movedTo(FIREBASE_HOST, '/', '', `https://${FIREBASE_HOST}`)).toBeNull();
    expect(movedTo(FIREBASE_HOST, '/', '', 'not a url')).toBeNull();
    expect(movedTo(FIREBASE_HOST, '/', '', 'http://powersummit.my')).toBeNull();
  });

  it('leaves a laptop that chose to stay on the old address alone', () => {
    expect(movedTo(FIREBASE_HOST, '/agenda', '', NEW, true)).toBeNull();
    expect(onFirebaseHost(`${FIREBASE_HOST}:443`)).toBe(true);
    expect(onFirebaseHost('powersummit.my')).toBe(false);
    expect(onFirebaseHost(null)).toBe(false);
  });
});
