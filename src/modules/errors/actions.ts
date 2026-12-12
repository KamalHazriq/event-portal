'use server';

import { revalidatePath } from 'next/cache';

import { requireAdminApi } from '@/lib/admin-guard';
import { recordActivity } from '@/modules/admins/record';

import { clearErrorLog } from './server';

/** Empties the recent errors list on the Overview page. */
export async function clearServerErrors(): Promise<void> {
  const auth = await requireAdminApi();
  if (!auth.ok) throw new Error('Not signed in.');
  await clearErrorLog();
  await recordActivity('Cleared the server error list', auth.session.operator);
  revalidatePath('/admin');
}
