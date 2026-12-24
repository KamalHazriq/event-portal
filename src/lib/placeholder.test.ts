import { describe, expect, it } from 'vitest';

import {
  isPlaceholderUrl,
  linkForEditor,
  linkOrComingSoon,
  looksUnconfirmed,
  resourceHasSomethingReady,
} from './placeholder';

describe('placeholders in the config', () => {
  it('spots example and replace-me links', () => {
    expect(isPlaceholderUrl('https://example.com/power-summit/posters')).toBe(true);
    expect(isPlaceholderUrl('https://events.example.com/x')).toBe(true);
    expect(isPlaceholderUrl('https://app.sli.do/event/REPLACE-WITH-REAL-SLIDO-EVENT')).toBe(true);
    expect(isPlaceholderUrl('not a url')).toBe(true);
    expect(isPlaceholderUrl('')).toBe(true);
  });

  it('lets real links through', () => {
    expect(isPlaceholderUrl('https://app.sli.do/event/abc123')).toBe(false);
    expect(isPlaceholderUrl('https://tnb.sharepoint.com/sites/x')).toBe(false);
  });

  it('counts a file uploaded to the portal as ready', () => {
    expect(isPlaceholderUrl('/files/aTBAc12345')).toBe(false);
    expect(linkForEditor('/files/abc12345')).toBe('/files/abc12345');
  });

  it('spots names and titles still to be confirmed', () => {
    expect(looksUnconfirmed('Two senior general managers, to confirm')).toBe(true);
    expect(looksUnconfirmed('Speaker TBC')).toBe(true);
    expect(looksUnconfirmed('Head of SPTx')).toBe(false);
  });
});

describe('downloads not ready yet', () => {
  it('turns "soon", "TBA" or no link into Coming soon, and shows it back as soon', () => {
    for (const typed of ['', 'soon', 'Coming soon', 'TBA', ' - ']) {
      const saved = linkOrComingSoon(typed);
      expect(isPlaceholderUrl(saved)).toBe(true);
      expect(linkForEditor(saved)).toBe('soon');
    }
    expect(linkOrComingSoon(' https://a.test/x.pdf ')).toBe('https://a.test/x.pdf');
  });

  it('counts a download as ready when it or one of its files can open', () => {
    const soon = linkOrComingSoon('soon');
    expect(resourceHasSomethingReady({ url: soon, files: [{ url: soon }] })).toBe(false);
    expect(resourceHasSomethingReady({ url: soon, files: [{ url: 'https://a.test/1.pdf' }] })).toBe(
      true,
    );
  });
});
