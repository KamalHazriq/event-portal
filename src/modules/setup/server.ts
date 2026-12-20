/** The setup waiting for a press of Confirm. Server only. */
import type { AttendeeImportRow } from '@/data/types';
import { getData } from '@/data';
import type { EventSetup } from '@/lib/config-overlay';

import type { SetupProblem } from './logic';

export const PENDING_KEY = 'setup.pending';

export type PendingSetup = {
  fileName: string;
  uploadedAt: string;
  uploadedBy: string;
  setup: EventSetup | null;
  participants: AttendeeImportRow[];
  errors: SetupProblem[];
  warnings: SetupProblem[];
};

export async function readPending(): Promise<PendingSetup | null> {
  const raw = await getData().settings.get(PENDING_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PendingSetup;
  } catch {
    return null;
  }
}

/**
 * Whether this portal may be replaced by a new event. Off unless the
 * deployment sets ALLOW_EVENT_SETUP=true, so the live summit portal stays as
 * it is and each new event runs on a portal of its own.
 */
export function setupAllowed(): boolean {
  return process.env.ALLOW_EVENT_SETUP === 'true';
}
