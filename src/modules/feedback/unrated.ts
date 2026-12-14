import { getData } from '@/data';
import { currentDeviceId } from '@/modules/backup/server';
import { currentPlayer } from '@/modules/points/server';

import { SETTING_KEYS } from './logic';

type Rateable = { id: string; feedbackEnabled: boolean; hidden?: boolean };

/**
 * The finished talks this person has not rated yet, while their form is
 * still open, for the gold "Not rated yet" mark in the agenda. Rated on any
 * of their phones counts. Three reads for the whole agenda.
 */
export async function unratedSessionIds(finished: Rateable[]): Promise<Set<string>> {
  const candidates = finished.filter((s) => s.feedbackEnabled && !s.hidden);
  if (candidates.length === 0) return new Set();
  const deviceId = await currentDeviceId();
  if (!deviceId) return new Set();
  const data = getData();
  const [me, links, senders, openSettings] = await Promise.all([
    currentPlayer(),
    data.players.links(),
    data.feedback.listSenders(),
    data.settings.getAll({ prefix: SETTING_KEYS.openFor('') }),
  ]);
  const myDevices = new Set([deviceId]);
  if (me) for (const l of links) if (l.attendeeId === me.id) myDevices.add(l.deviceId);
  const rated = new Set(
    senders
      .filter((s) => myDevices.has(s.deviceId) || (me && s.attendeeId === me.id))
      .map((s) => s.formId),
  );
  const closed = new Set(
    openSettings
      .filter((s) => s.value === 'closed')
      .map((s) => s.key.slice(SETTING_KEYS.openFor('').length)),
  );
  return new Set(candidates.filter((s) => !rated.has(s.id) && !closed.has(s.id)).map((s) => s.id));
}
