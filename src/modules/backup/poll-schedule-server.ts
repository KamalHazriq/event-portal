/**
 * Opening polls: by hand from the Polls page, or by themselves at a set time.
 * Server only.
 *
 * The timed ones are opened by whatever checks the clock every minute: the
 * Cloud Scheduler job (docs/CRON.md) when it is set up, and otherwise the
 * big screen and the Live page, which refresh every few seconds.
 */
import { revalidatePath } from 'next/cache';

import { getData } from '@/data';
import { getEventConfig } from '@/lib/config';
import { localDateTimeToInstant } from '@/lib/time';
import { pushToAll } from '@/modules/announce/push';
import { recordActivity } from '@/modules/admins/record';

import { duePolls, POLL_OPEN_PREFIX, scheduledPolls } from './poll-schedule';

/** Opens a poll (closing any other) and tells every phone with alerts on. */
export async function openPollNow(id: string): Promise<boolean> {
  const data = getData();
  const opened = await data.polls.setStatus(id, 'open');
  if (!opened) return false;
  // A poll opened by hand no longer needs its timer.
  await data.settings.remove(POLL_OPEN_PREFIX + id).catch(() => false);
  const poll = await data.polls.get(id);
  if (poll) {
    // Waited for: the hosting may pause a server once it has answered, which
    // would cut a send still running in the background short.
    await pushToAll({
      title: `${getEventConfig().event.shortName}: a poll is open`,
      body: poll.question,
      url: '/poll',
      tag: 'poll-open',
    }).catch(() => undefined);
  }
  return true;
}

export async function scheduledPollTimes(): Promise<Map<string, string>> {
  return scheduledPolls(await getData().settings.getAll());
}

export async function schedulePoll(id: string, at: string | null): Promise<void> {
  const settings = getData().settings;
  if (at) await settings.set(POLL_OPEN_PREFIX + id, at);
  else await settings.remove(POLL_OPEN_PREFIX + id);
}

let running = false;

/** Opens every poll whose time has come. Returns how many opened. */
export async function dispatchDuePolls(now: Date = new Date()): Promise<number> {
  if (running) return 0;
  running = true;
  try {
    const data = getData();
    const timezone = getEventConfig().event.timezone;
    const due = duePolls(await scheduledPollTimes(), now, (local) =>
      localDateTimeToInstant(local, timezone),
    );
    let opened = 0;
    for (const id of due) {
      // Only the copy whose remove succeeds opens it.
      if (!(await data.settings.remove(POLL_OPEN_PREFIX + id))) continue;
      const poll = await data.polls.get(id);
      if (!poll || poll.status !== 'draft') continue;
      if (await openPollNow(id)) {
        opened += 1;
        await recordActivity('Opened a scheduled poll', 'timer');
      }
    }
    if (opened > 0) {
      revalidatePath('/admin/polls');
      revalidatePath('/admin/big-screen');
    }
    return opened;
  } finally {
    running = false;
  }
}
