'use server';

import { revalidatePath } from 'next/cache';

import { getData } from '@/data';
import { requireAdminApi } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { plainText } from '@/lib/text';
import { SCREEN_KEYS } from '@/modules/big-screen/logic';
import { validatePollInput } from '@/modules/polls/logic';
import { backupValue, QA_KEYS } from '@/modules/qa/logic';
import { questionsChannel } from './server';
import { openPollNow, schedulePoll } from './poll-schedule-server';
import { parseOpenAt } from './poll-schedule';
import { recordActivity } from '@/modules/admins/record';

/**
 * Admin controls for the backup Q&A and polls. Each checks the session
 * itself: a Server Action is a public endpoint whatever renders the form.
 */
async function assertAdmin(): Promise<void> {
  const auth = await requireAdminApi();
  if (!auth.ok) throw new Error('Not signed in.');
}

function done(): void {
  for (const path of ['/admin/qa', '/admin/polls', '/admin/live', '/admin/big-screen']) {
    revalidatePath(path);
  }
}

/** Slido is down: switch attendees over to the portal's own Q&A and polls. */
export async function setBackupMode(formData: FormData): Promise<void> {
  await assertAdmin();
  const on = formData.get('mode') === 'on';
  await getData().settings.set(QA_KEYS.backupMode, backupValue(on, questionsChannel()));
  await recordActivity(
    on ? 'Switched attendees to the portal Q&A and polls' : 'Switched attendees to Slido',
  );
  done();
}

/* -------------------------------------------------------------------- Q&A */

export async function moderateQuestion(formData: FormData): Promise<void> {
  await assertAdmin();
  const id = plainText(formData.get('id'), 64);
  const act = String(formData.get('act') ?? '');
  const data = getData();
  if (act === 'approve') await data.questions.setStatus(id, 'approved');
  else if (act === 'answered') await data.questions.setStatus(id, 'answered');
  else if (act === 'hide') await data.questions.setStatus(id, 'hidden');
  else if (act === 'pin') await data.questions.setPinned(id, true);
  else if (act === 'unpin') await data.questions.setPinned(id, false);
  else if (act === 'delete') await data.questions.remove(id);
  const did: Record<string, string> = {
    approve: 'Approved a question',
    answered: 'Marked a question as answered',
    hide: 'Hid a question',
    pin: 'Pinned a question',
    unpin: 'Unpinned a question',
    delete: 'Deleted a question',
  };
  if (did[act]) await recordActivity(did[act]);
  done();
}

export async function setPremoderation(formData: FormData): Promise<void> {
  await assertAdmin();
  const sessionId = plainText(formData.get('sessionId'), 64);
  if (!getEventConfig().days.some((d) => d.sessions.some((s) => s.id === sessionId))) return;
  await getData().settings.set(
    QA_KEYS.premoderation(sessionId),
    formData.get('mode') === 'off' ? 'off' : 'on',
  );
  done();
}

export async function showQuestionsOnScreen(formData: FormData): Promise<void> {
  await assertAdmin();
  const sessionId = plainText(formData.get('sessionId'), 64);
  const data = getData();
  await data.settings.set(QA_KEYS.screenSession, sessionId);
  await data.settings.set(SCREEN_KEYS.view, 'qa');
  await recordActivity('Put the top questions on the big screen');
  done();
}

/* ------------------------------------------------------------------ polls */

export async function createPoll(formData: FormData): Promise<void> {
  await assertAdmin();
  const checked = validatePollInput({
    question: plainText(formData.get('question'), 400),
    kind: String(formData.get('kind') ?? ''),
    optionLines: String(formData.get('options') ?? '').slice(0, 4000),
  });
  // The form has "required" on its fields; this is the safety net.
  if (!checked.ok) return;
  const poll = await getData().polls.create(checked.value);
  const at = parseOpenAt(formData.get('openAt'));
  if (at) await schedulePoll(poll.id, at);
  await recordActivity(at ? 'Wrote a new poll, set to open by itself' : 'Wrote a new poll');
  done();
}

/** Changes the wording of a poll that has not been opened yet, and its timer. */
export async function editPoll(formData: FormData): Promise<void> {
  await assertAdmin();
  const id = plainText(formData.get('id'), 64);
  const checked = validatePollInput({
    question: plainText(formData.get('question'), 400),
    kind: String(formData.get('kind') ?? ''),
    optionLines: String(formData.get('options') ?? '').slice(0, 4000),
  });
  if (!checked.ok) return;
  if (!(await getData().polls.update(id, checked.value))) return;
  await schedulePoll(id, parseOpenAt(formData.get('openAt')));
  await recordActivity('Edited a poll');
  done();
}

/** Adds any poll listed in config/event.json that is not there yet. */
export async function loadPollsFromConfig(): Promise<void> {
  await assertAdmin();
  const data = getData();
  const existing = new Set((await data.polls.list()).map((p) => p.id));
  for (const preset of getEventConfig().polls) {
    if (existing.has(`config-${preset.id}`)) continue;
    const checked = validatePollInput({
      question: preset.question,
      kind: preset.kind,
      optionLines: preset.options.join('\n'),
    });
    if (checked.ok) await data.polls.create({ id: `config-${preset.id}`, ...checked.value });
  }
  done();
}

export async function controlPoll(formData: FormData): Promise<void> {
  await assertAdmin();
  const id = plainText(formData.get('id'), 64);
  const act = String(formData.get('act') ?? '');
  const data = getData();
  if (act === 'open') {
    // Also tells every phone with alerts on, and drops any timer it had.
    await openPollNow(id);
  } else if (act === 'unschedule') await schedulePoll(id, null);
  else if (act === 'close') await data.polls.setStatus(id, 'closed');
  else if (act === 'reveal') await data.polls.setRevealed(id, true);
  else if (act === 'conceal') await data.polls.setRevealed(id, false);
  else if (act === 'delete' && formData.get('confirm') === 'yes') await data.polls.remove(id);
  else if (act === 'screen') await data.settings.set(SCREEN_KEYS.view, 'poll');
  const did: Record<string, string> = {
    open: 'Opened a poll',
    close: 'Closed a poll',
    reveal: 'Revealed poll results',
    conceal: 'Hid poll results',
    delete: 'Deleted a poll',
    unschedule: 'Cancelled a poll timer',
    screen: 'Put the poll on the big screen',
  };
  if (did[act] && (act !== 'delete' || formData.get('confirm') === 'yes')) {
    await recordActivity(did[act]);
  }
  done();
}
