import { describe, expect, it } from 'vitest';

import {
  announcementAlert,
  eventFeedbackReminder,
  feedbackReminder,
  luckyDrawWinAlert,
  pollOpenAlert,
  teamWaitingAlert,
} from './messages';

describe('alert messages', () => {
  it('opens the feedback form of that very session', () => {
    const m = feedbackReminder({ id: 'd2-breakout-1', title: 'Breakout 1' });
    expect(m.url).toBe('/feedback/d2-breakout-1');
    expect(m.title).toBe('How was "Breakout 1"?');
    expect(m.tag).toBe('feedback-d2-breakout-1');
  });

  it('opens the whole-summit form at the end', () => {
    expect(eventFeedbackReminder('Power Summit').url).toBe('/feedback/event');
  });

  it('opens the poll, and tells a winner where to collect', () => {
    expect(pollOpenAlert('Power Summit', 'Which focus area?').url).toBe('/poll');
    expect(luckyDrawWinAlert('Power Summit', 'Massager').body).toBe(
      'Massager. Collect it at the registration desk.',
    );
  });

  it('sends an announcement where it says, or home', () => {
    const base = { shortName: 'Power Summit', text: 'Lunch is served', teamOnly: false };
    expect(announcementAlert({ ...base, href: '/agenda' }).url).toBe('/agenda');
    expect(announcementAlert({ ...base, href: '' }).url).toBe('/');
    expect(announcementAlert({ ...base, href: '', teamOnly: true }).url).toBe('/admin');
  });

  it('sends the team to the right approval page', () => {
    expect(teamWaitingAlert('photo').url).toBe('/admin/photos');
    expect(teamWaitingAlert('comment').url).toBe('/admin/comments');
  });
});
