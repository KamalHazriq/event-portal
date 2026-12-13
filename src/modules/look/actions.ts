'use server';

import { revalidatePath } from 'next/cache';

import { getData } from '@/data';
import { requireAdminApi } from '@/lib/admin-guard';
import {
  isPortalStyle,
  isTextSize,
  SPLASH_KEY,
  STYLE_INFO,
  STYLE_KEY,
  TEXT_SIZE_KEY,
  TEXT_SIZES,
} from '@/lib/look';
import { recordActivity } from '@/modules/admins/record';

/** Switches the whole portal to another style. Colours stay as they are. */
export async function setStyle(formData: FormData): Promise<void> {
  const auth = await requireAdminApi();
  if (!auth.ok) throw new Error('Not signed in.');
  const style = formData.get('style');
  if (!isPortalStyle(style)) return;
  await getData().settings.set(STYLE_KEY, style);
  await recordActivity(`Switched the portal to the ${STYLE_INFO[style].title} style`);
  revalidatePath('/', 'layout');
}

/** Turns the opening splash on attendee phones on or off. */
export async function setSplash(formData: FormData): Promise<void> {
  const auth = await requireAdminApi();
  if (!auth.ok) throw new Error('Not signed in.');
  const on = formData.get('mode') === 'on';
  await getData().settings.set(SPLASH_KEY, on ? 'on' : 'off');
  await recordActivity(on ? 'Turned the opening splash on' : 'Turned the opening splash off');
  revalidatePath('/', 'layout');
}

/** Sets the text size on every attendee page. */
export async function setTextSize(formData: FormData): Promise<void> {
  const auth = await requireAdminApi();
  if (!auth.ok) throw new Error('Not signed in.');
  const size = formData.get('size');
  if (!isTextSize(size)) return;
  await getData().settings.set(TEXT_SIZE_KEY, size);
  await recordActivity(`Set the text size to ${TEXT_SIZES[size].label}`);
  revalidatePath('/', 'layout');
}
