import { describe, expect, it } from 'vitest';

import { isPortalStyle, resolveStyle, splashAllowedOn } from './look';

describe('the portal style', () => {
  it('uses the stored choice when it is a style we have', () => {
    expect(resolveStyle('ruled', 'classic')).toBe('ruled');
    expect(resolveStyle('classic', 'ruled')).toBe('classic');
  });

  it('falls back to the config default otherwise', () => {
    expect(resolveStyle(null, 'ruled')).toBe('ruled');
    expect(resolveStyle('neon', 'classic')).toBe('classic');
    expect(isPortalStyle('neon')).toBe(false);
  });
});

describe('the opening splash', () => {
  it('shows on the attendee pages', () => {
    expect(splashAllowedOn('/')).toBe(true);
    expect(splashAllowedOn('/agenda')).toBe(true);
    expect(splashAllowedOn('/session/d1-opening')).toBe(true);
    expect(splashAllowedOn('/committees')).toBe(true);
  });

  it('never on the welcome step or a check in link', () => {
    expect(splashAllowedOn('/welcome')).toBe(false);
    expect(splashAllowedOn('/c/D10001')).toBe(false);
    expect(splashAllowedOn('/pass')).toBe(false);
  });
});
