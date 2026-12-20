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
