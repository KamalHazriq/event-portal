'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { getData } from '@/data';
import { requireAdminApi } from '@/lib/admin-guard';
import { getEventConfig, loadFileConfig } from '@/lib/config';
import {
  mergeConfig,
  overlayRaw,
  parseOverlay,
  serialiseOverlay,
  type ConfigOverlay,
} from '@/lib/config-overlay';
import { refreshConfigOverlay, storeOverlay } from '@/lib/config-sync';
import { canonicalDepartment } from '@/lib/departments';
import { recordActivity } from '@/modules/admins/record';
import { applySecretariatList } from '@/modules/attendees/secretariat';

import { PENDING_KEY, readPending, setupAllowed } from './server';

const PATH = '/admin/setup';

async function begin(): Promise<string> {
  const auth = await requireAdminApi();
  if (!auth.ok) throw new Error('Not signed in.');
  await refreshConfigOverlay(true);
  return auth.session.operator;
}

function back(result: string, extra: Record<string, string> = {}): never {
  redirect(`${PATH}?${new URLSearchParams({ result, ...extra }).toString()}`);
}

/**
 * The edits that belong to the old agenda (sessions, speakers, resources,
 * event details, the agenda plan) go: they point at the old ids. The info
 * page, department names, footer and Slido stay.
 */
function withoutAgendaEdits(overlay: ConfigOverlay): ConfigOverlay {
  const kept = { ...overlay };
  delete kept.sessions;
  delete kept.addedSessions;
  delete kept.speakers;
  delete kept.addedSpeakers;
  delete kept.resources;
  delete kept.event;
  delete kept.agendaPlan;
  return kept;
}

/** Puts the previewed setup in: the new event, and the participants list. */
export async function confirmSetup(): Promise<void> {
  const operator = await begin();
  if (!setupAllowed()) back('locked');
  const pending = await readPending();
  if (!pending?.setup || pending.errors.length > 0) back('nothing');

  const overlay: ConfigOverlay = {
    ...withoutAgendaEdits(parseOverlay(overlayRaw())),
    setup: { ...pending.setup, appliedAt: new Date().toISOString(), appliedBy: operator },
  };
  const raw = serialiseOverlay(overlay);
  const { problems } = mergeConfig(loadFileConfig(), raw);
  if (problems.length > 0) back('failed', { problems: problems.join(' | ') });
  await storeOverlay(raw);

  let added = 0;
  let updated = 0;
  if (pending.participants.length > 0) {
    const config = getEventConfig();
    const result = await getData().attendees.importRows(
      pending.participants.map((row) => ({
        ...row,
        department: canonicalDepartment(config, row.department ?? ''),
      })),
    );
    await applySecretariatList();
    added = result.created;
    updated = result.updated;
  }
  await getData().settings.remove(PENDING_KEY);
  const sessions = pending.setup.days.reduce((n, d) => n + d.sessions.length, 0);
  await recordActivity(
    `Set up the event from ${pending.fileName}: ${pending.setup.days.length} days, ${sessions} sessions, ${added} people added, ${updated} updated`,
    operator,
  );
  revalidatePath('/', 'layout');
  back('applied', { added: String(added), updated: String(updated) });
}

/** Drops the uploaded file without using it. */
export async function cancelSetup(): Promise<void> {
  await begin();
  await getData().settings.remove(PENDING_KEY);
  revalidatePath(PATH);
  back('cancelled');
}

/**
 * Goes back to the event file's own agenda. Agenda edits made since the
 * setup go too, since they belong to it. Participants are not removed.
 */
export async function undoSetup(): Promise<void> {
  const operator = await begin();
  const overlay = parseOverlay(overlayRaw());
  if (!overlay.setup) back('nothing');
  const kept = withoutAgendaEdits(overlay);
  delete kept.setup;
  await storeOverlay(serialiseOverlay(kept));
  await recordActivity('Undid the event setup: back to the event file', operator);
  revalidatePath('/', 'layout');
  back('undone');
}
