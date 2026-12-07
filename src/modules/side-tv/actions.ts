'use server';

import { revalidatePath } from 'next/cache';

import { getData } from '@/data';
import { requireAdminApi } from '@/lib/admin-guard';
import { recordActivity } from '@/modules/admins/record';

import { isSideTvView, MAX_SECONDS, MIN_SECONDS, SIDE_TV_KEYS, SIDE_TV_VIEWS } from './logic';

async function signedIn(): Promise<string> {
  const auth = await requireAdminApi();
  if (!auth.ok) throw new Error('Not signed in.');
  return auth.session.operator;
}

function done(): void {
  revalidatePath('/admin/big-screen');
}

/** A tile on the Side screen tab: hold that view until told otherwise. */
export async function holdSideView(formData: FormData): Promise<void> {
  const operator = await signedIn();
  const view = String(formData.get('view') ?? '');
  if (!isSideTvView(view)) return;
  const data = getData();
  await data.settings.set(SIDE_TV_KEYS.hold, view);
  await data.settings.set(SIDE_TV_KEYS.mode, 'hold');
  await recordActivity(`Side screen: holding ${view}`, operator);
  done();
}

/** The rotation: the ticked views with their seconds, and start rotating. */
export async function rotateSideViews(formData: FormData): Promise<void> {
  const operator = await signedIn();
  const loop = SIDE_TV_VIEWS.filter((view) => formData.get(`on-${view}`) === 'on').map((view) => {
    const n = Math.round(Number(formData.get(`sec-${view}`)));
    const seconds = Number.isFinite(n) ? Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, n)) : 15;
    return { view, seconds };
  });
  const data = getData();
  // An empty list keeps the last rotation, rather than a blank screen.
  if (loop.length > 0) await data.settings.set(SIDE_TV_KEYS.loop, JSON.stringify(loop));
  await data.settings.set(SIDE_TV_KEYS.mode, 'rotate');
  await recordActivity(`Side screen: rotating ${loop.length || 'the saved'} views`, operator);
  done();
}
