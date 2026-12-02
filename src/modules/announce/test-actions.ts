'use server';

/**
 * The Test notifications page: sends any of the portal's alerts to this
 * device only, built exactly as the real one is (messages.ts), so the words
 * and the page it opens can be checked without disturbing anyone else.
 */
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { getData } from '@/data';
import { requireAdminApi } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { DEVICE_COOKIE, readDeviceId } from '@/lib/device';
import { plainText } from '@/lib/text';

import {
  announcementAlert,
  eventFeedbackReminder,
  feedbackReminder,
  luckyDrawWinAlert,
  pollOpenAlert,
  teamWaitingAlert,
} from './messages';
import { pushToDevice, type PushMessage } from './push';

const TEST_KINDS = [
  'feedback',
  'event-feedback',
  'poll',
  'announcement',
  'lucky-draw',
  'team-message',
  'team-photo',
  'team-comment',
] as const;
type TestKind = (typeof TEST_KINDS)[number];

async function messageFor(kind: TestKind, sessionId: string): Promise<PushMessage | null> {
  const config = getEventConfig();
  const shortName = config.event.shortName;
  switch (kind) {
    case 'feedback': {
      const session = config.days
        .flatMap((d) => d.sessions)
        .find((s) => s.id === sessionId && s.feedbackEnabled && !s.hidden);
      return session ? feedbackReminder(session) : null;
    }
    case 'event-feedback':
      return eventFeedbackReminder(shortName);
    case 'poll': {
      // The open poll if there is one, else the first one written, else an example.
      const polls = await getData()
        .polls.list()
        .catch(() => []);
      const poll = polls.find((p) => p.status === 'open') ?? polls[0];
      return pollOpenAlert(shortName, poll?.question ?? 'Which focus area should we start with?');
    }
    case 'announcement':
      return announcementAlert({
        shortName,
        text: 'A test announcement. Only this device got it.',
        href: '',
        teamOnly: false,
      });
    case 'lucky-draw':
      return luckyDrawWinAlert(shortName, 'Test prize');
    case 'team-message':
      return announcementAlert({
        shortName,
        text: 'A test message to the team. Only this device got it.',
        href: '',
        teamOnly: true,
      });
    case 'team-photo':
      return teamWaitingAlert('photo');
    case 'team-comment':
      return teamWaitingAlert('comment');
  }
}

export async function sendTestNotification(formData: FormData): Promise<void> {
  const auth = await requireAdminApi();
  if (!auth.ok) throw new Error('Not signed in.');
  const kind = String(formData.get('kind') ?? '') as TestKind;
  const sessionId = plainText(formData.get('sessionId'), 64);
  const back = (result: string) =>
    redirect(
      `/admin/notifications?sent=${kind}${sessionId ? `&session=${encodeURIComponent(sessionId)}` : ''}&result=${result}#${kind === 'feedback' ? `fb-${sessionId}` : kind}`,
    );
  if (!TEST_KINDS.includes(kind)) back('unknown');
  const message = await messageFor(kind, sessionId);
  if (!message) back('unknown');
  const deviceId = readDeviceId((await cookies()).get(DEVICE_COOKIE)?.value);
  if (!deviceId) back('none');
  // The title says it is a test; the words and the link are the real ones.
  const result = await pushToDevice(deviceId!, { ...message!, title: `Test: ${message!.title}` });
  back(result.sent > 0 ? 'sent' : result.failed > 0 ? 'failed' : 'none');
}
