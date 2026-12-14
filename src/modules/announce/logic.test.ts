import { describe, expect, it } from 'vitest';

import {
  bannerFree,
  alertSupport,
  cleanAnnouncementText,
  dueFeedbackNudges,
  isPushServiceUrl,
  justEndedId,
  isLive,
  parseAnnouncement,
  parseHistory,
  screenAnnouncement,
  safeHref,
} from './logic';

const base = {
  serviceWorker: true,
  pushManager: true,
  notification: true,
  ios: false,
  standalone: false,
  permission: 'default' as const,
};

describe('announcements', () => {
  it('reads a stored announcement, and only links inside the portal', () => {
    const raw = JSON.stringify({
      id: 'a',
      text: 'Bus at 7:30',
      href: 'https://evil.example',
      at: '2026-12-14T00:00:00Z',
      pushed: 3,
    });
    expect(parseAnnouncement(raw)).toMatchObject({ text: 'Bus at 7:30', href: '' });
    expect(parseAnnouncement('nope')).toBeNull();
    expect(parseAnnouncement('{"id":1}')).toBeNull();
    expect(safeHref('/agenda')).toBe('/agenda');
    expect(safeHref('//evil.example')).toBe('');
    expect(safeHref('javascript:alert(1)')).toBe('');
  });

  it('stops showing after twelve hours', () => {
    const a = { id: 'a', text: 'x', href: '', at: '2026-12-14T00:00:00Z', pushed: null };
    expect(isLive(a, new Date('2026-12-14T11:59:00Z'))).toBe(true);
    expect(isLive(a, new Date('2026-12-14T12:01:00Z'))).toBe(false);
    expect(isLive(null, new Date())).toBe(false);
  });

  it('keeps one tidy line', () => {
    expect(cleanAnnouncementText('  Bus\n\nleaves   7:30 ')).toBe('Bus leaves 7:30');
    expect(cleanAnnouncementText('x'.repeat(300))).toHaveLength(300);
    expect(cleanAnnouncementText('x'.repeat(1200))).toHaveLength(1000);
  });

  it('keeps the history readable', () => {
    expect(parseHistory('[{"id":"a","text":"t","href":"","at":"x"},{"bad":1}]')).toHaveLength(1);
    expect(parseHistory(null)).toEqual([]);
  });
});

describe('alertSupport', () => {
  it('is ready on a phone that supports it', () => {
    expect(alertSupport(base)).toBe('ready');
  });
  it('asks iPhone users to add to the home screen first', () => {
    expect(alertSupport({ ...base, ios: true })).toBe('install-first');
    expect(alertSupport({ ...base, ios: true, standalone: true })).toBe('ready');
  });
  it('says when the browser blocked it, or cannot do it', () => {
    expect(alertSupport({ ...base, permission: 'denied' })).toBe('blocked');
    expect(alertSupport({ ...base, pushManager: false })).toBe('unsupported');
  });
});

describe('dueFeedbackNudges', () => {
  const toMin = (c: string) => Number(c.slice(0, 2)) * 60 + Number(c.slice(3));
  const days = [
    {
      date: '2026-12-14',
      sessions: [
        { id: 'talk', feedbackEnabled: true, end: '10:00' },
        { id: 'break', feedbackEnabled: false, end: '10:00' },
        { id: 'hidden', feedbackEnabled: true, hidden: true, end: '10:00' },
      ],
    },
  ];
  it('reminds once, in the quarter hour after a talk with feedback', () => {
    const at = (minutes: number) => ({ date: '2026-12-14', minutes });
    expect(dueFeedbackNudges(days, at(599), () => false, toMin)).toEqual([]);
    expect(dueFeedbackNudges(days, at(600), () => false, toMin).map((s) => s.id)).toEqual(['talk']);
    expect(dueFeedbackNudges(days, at(614), () => false, toMin)).toHaveLength(1);
    expect(dueFeedbackNudges(days, at(615), () => false, toMin)).toEqual([]);
    expect(dueFeedbackNudges(days, at(605), () => true, toMin)).toEqual([]);
    expect(
      dueFeedbackNudges(days, { date: '2026-12-15', minutes: 605 }, () => false, toMin),
    ).toEqual([]);
  });
});

describe('isPushServiceUrl', () => {
  it('accepts the browser push services only', () => {
    expect(isPushServiceUrl('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
    expect(isPushServiceUrl('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
    expect(isPushServiceUrl('https://web.push.apple.com/abc')).toBe(true);
    expect(isPushServiceUrl('https://wns2-par02p.notify.windows.com/w/?token=x')).toBe(true);
    expect(isPushServiceUrl('https://evil.example/collect')).toBe(false);
    expect(isPushServiceUrl('https://fcm.googleapis.com.evil.example/x')).toBe(false);
    expect(isPushServiceUrl('http://fcm.googleapis.com/x')).toBe(false);
    expect(isPushServiceUrl('not a url')).toBe(false);
  });
});

describe('screenAnnouncement', () => {
  const base = {
    id: 'a',
    text: 'Lunch is served',
    href: '',
    at: '2026-12-14T04:00:00Z',
    pushed: null,
  };
  const now = new Date('2026-12-14T05:00:00Z');
  it('shows a live announcement, unless it is team only or kept off the screen', () => {
    expect(screenAnnouncement(base, now)).toBe('Lunch is served');
    expect(screenAnnouncement({ ...base, screen: true }, now)).toBe('Lunch is served');
    expect(screenAnnouncement({ ...base, screen: false }, now)).toBeNull();
    expect(screenAnnouncement({ ...base, audience: 'team' }, now)).toBeNull();
    expect(screenAnnouncement(base, new Date('2026-12-15T05:00:00Z'))).toBeNull();
    expect(screenAnnouncement(null, now)).toBeNull();
  });
});

describe('justEndedId', () => {
  const raw = JSON.stringify({ id: 'talk', date: '2026-12-14', at: '2026-12-14T03:00:00.000Z' });
  const at = Date.parse('2026-12-14T03:00:00.000Z');
  it('names the session moved on from, for a quarter of an hour, on its day', () => {
    expect(justEndedId(raw, '2026-12-14', at + 60_000)).toBe('talk');
    expect(justEndedId(raw, '2026-12-14', at + 16 * 60_000)).toBeNull();
    expect(justEndedId(raw, '2026-12-15', at + 60_000)).toBeNull();
    expect(justEndedId('nonsense', '2026-12-14', at)).toBeNull();
  });
});

describe('bannerFree', () => {
  const now = new Date('2026-12-14T06:00:00Z');
  const base = { id: 'a', text: 'Buses leave at 5 pm', href: '', pushed: null, minutes: 60 };
  it('keeps a banner a person posted while it is still up', () => {
    expect(bannerFree({ ...base, at: '2026-12-14T05:30:00Z' }, now)).toBe(false);
  });
  it('is free once that banner has gone, or when there is none', () => {
    expect(bannerFree({ ...base, at: '2026-12-14T04:00:00Z' }, now)).toBe(true);
    expect(bannerFree(null, now)).toBe(true);
  });
  it('may replace an earlier automatic banner', () => {
    expect(bannerFree({ ...base, at: '2026-12-14T05:55:00Z', auto: true }, now)).toBe(true);
  });
});
