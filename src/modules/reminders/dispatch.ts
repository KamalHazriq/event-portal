/**
 * Sends the reminders whose time has come. Server only.
 *
 * Called by Cloud Scheduler (POST /api/cron/reminders, every minute) and,
 * as a back-up, whenever the big screen or the live page is open. A reminder
 * is marked sent before it goes out, so two callers at once cannot both send it.
 */
import { getData } from '@/data';
import { getEventConfig } from '@/lib/config';
import { localDateTimeToInstant } from '@/lib/time';
import { publishAnnouncement } from '@/modules/announce/publish';

import {
  dueReminders,
  parseReminders,
  REMINDERS_KEY,
  REMINDERS_PING_KEY,
  REMINDER_SENT_PREFIX,
  type Reminder,
} from './logic';

export async function loadReminders(): Promise<Reminder[]> {
  return parseReminders(await getData().settings.get(REMINDERS_KEY));
}

export async function saveReminders(list: Reminder[]): Promise<void> {
  await getData().settings.set(REMINDERS_KEY, JSON.stringify(list));
}

let running = false;
/** When this server copy last wrote the "scheduler is running" time. */
let lastPing = 0;
/**
 * At most once a minute: the big screen calls this every few seconds, and each
 * write would also empty this copy's settings cache for every page. Announce
 * counts the scheduler as running if it was seen in the last three minutes.
 */
const PING_EVERY_MS = 60_000;

export async function dispatchDueReminders(now: Date = new Date()): Promise<number> {
  if (running) return 0;
  running = true;
  try {
    const settings = getData().settings;
    if (now.getTime() - lastPing >= PING_EVERY_MS) {
      await settings.set(REMINDERS_PING_KEY, now.toISOString());
      lastPing = now.getTime();
    }
    const timezone = getEventConfig().event.timezone;
    const list = await loadReminders();
    const due = dueReminders(list, now, (local) => localDateTimeToInstant(local, timezone));
    if (due.length === 0) return 0;

    // Claim each one first: the cron job and the big screen can both get here
    // in the same second, on different server copies, and only the copy whose
    // claim succeeds sends it.
    const mine: typeof due = [];
    for (const r of due) {
      if (await settings.claim(`${REMINDER_SENT_PREFIX}${r.id}`, now.toISOString())) mine.push(r);
    }
    if (mine.length === 0) return 0;
    // Shown as sent on the Announce page.
    const ids = new Set(mine.map((r) => r.id));
    const fresh = await loadReminders();
    await saveReminders(
      fresh.map((r) => (ids.has(r.id) ? { ...r, sentAt: now.toISOString() } : r)),
    );
    // Posted just like one sent by hand: a banner for everyone, a notification.
    for (const r of mine) {
      await publishAnnouncement({
        text: r.text,
        href: r.href ?? '',
        teamOnly: r.audience === 'team',
        push: r.push ?? true,
        minutes: r.minutes,
        banner: r.banner ?? true,
        operator: 'scheduled',
      }).catch(() => null);
    }
    return mine.length;
  } finally {
    running = false;
  }
}
