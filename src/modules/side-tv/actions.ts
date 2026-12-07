'use server';

import { revalidatePath } from 'next/cache';

import { getData } from '@/data';
import { requireAdminApi } from '@/lib/admin-guard';
import { recordActivity } from '@/modules/admins/record';

import { isSideTvView, MAX_SECONDS, MIN_SECONDS, SIDE_TV_KEYS, SIDE_TV_VIEWS } from './logic';

/** Saves the side TV: rotate or hold, the view to hold, and the loop. */
export async function saveSideTv(formData: FormData): Promise<void> {
  const auth = await requireAdminApi();
  if (!auth.ok) throw new Error('Not signed in.');
  const data = getData();

  const mode = formData.get('mode') === 'hold' ? 'hold' : 'rotate';
  const hold = String(formData.get('hold') ?? '');
  const loop = SIDE_TV_VIEWS.filter((view) => formData.get(`on-${view}`) === 'on').map((view) => {
    const n = Math.round(Number(formData.get(`sec-${view}`)));
    const seconds = Number.isFinite(n) ? Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, n)) : 15;
    return { view, seconds };
  });

  await data.settings.set(SIDE_TV_KEYS.mode, mode);
  if (isSideTvView(hold)) await data.settings.set(SIDE_TV_KEYS.hold, hold);
  // An empty loop is kept as the default, rather than a blank TV.
  if (loop.length > 0) await data.settings.set(SIDE_TV_KEYS.loop, JSON.stringify(loop));
  await recordActivity(
    mode === 'hold' ? `Side TV: holding ${hold}` : `Side TV: rotating ${loop.length} views`,
    auth.session.operator,
  );
  revalidatePath('/admin/big-screen');
}
