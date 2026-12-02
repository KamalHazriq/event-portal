import { cookies } from 'next/headers';

import { getData } from '@/data';
import { getEventConfig } from '@/lib/config';
import { currentPlayer } from '@/modules/points/server';

import { ASK_FIRST_KEY, GUEST_COOKIE } from './logic';

/** Whether "Who are you?" is switched on at all: in the event file and on the day. */
export async function askingNames(): Promise<boolean> {
  const config = getEventConfig();
  if (!config.features.askNameFirst || !config.features.leaderboard) return false;
  try {
    return (await getData().settings.get(ASK_FIRST_KEY)) !== 'off';
  } catch {
    // If the database cannot be reached, never block the page over a name.
    return false;
  }
}

/**
 * Whether this device still has to say who it is. Every device is asked,
 * secretariat phones included, unless the secretariat skipped it for this
 * visit on the Welcome page.
 */
export async function needsName(): Promise<boolean> {
  if (!(await askingNames())) return false;
  if ((await cookies()).has(GUEST_COOKIE)) return false;
  try {
    return !(await currentPlayer());
  } catch {
    return false;
  }
}
