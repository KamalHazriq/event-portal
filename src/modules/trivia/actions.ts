'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { getData } from '@/data';
import { requireAdminApi } from '@/lib/admin-guard';
import { plainText } from '@/lib/text';
import { recordActivity } from '@/modules/admins/record';

import { newId } from '@/lib/ids';
import { safePhoto } from '@/modules/loop/logic';

import {
  FACT_PHOTO_PREFIX,
  factPhotoUrl,
  FACTS_KEY,
  MAX_FACT_TEXT,
  MAX_FACT_TOPIC,
  MAX_FACTS,
  parseFacts,
} from './facts';

async function assertAdmin(): Promise<string> {
  const auth = await requireAdminApi();
  if (!auth.ok) throw new Error('Not signed in.');
  return auth.session.operator;
}

/** Saves the whole Did you know list from the form, rows with no words left out. */
export async function saveFacts(formData: FormData): Promise<void> {
  const operator = await assertAdmin();
  const topics = formData.getAll('topic').map(String);
  const texts = formData.getAll('text').map(String);
  const images = formData.getAll('image').map(String);
  const photos = formData.getAll('photo').map(String);
  const data = getData();
  // A new photo chosen for a row replaces the one picked in its list.
  for (let i = 0; i < texts.length; i++) {
    const photo = safePhoto(photos[i]);
    if (!photo) continue;
    const id = newId();
    await data.settings.set(`${FACT_PHOTO_PREFIX}${id}`, photo);
    images[i] = factPhotoUrl(id);
  }
  const removed = new Set(formData.getAll('remove').map(String));
  const rows = texts
    .map((text, i) => ({
      topic: plainText(topics[i] ?? '', MAX_FACT_TOPIC).trim(),
      text: plainText(text, MAX_FACT_TEXT).trim(),
      image: images[i] ?? '',
    }))
    .filter((_, i) => !removed.has(String(i)))
    .filter((r) => r.text.length > 0)
    .slice(0, MAX_FACTS);
  // Cleaned the same way the Home page reads it.
  const clean = parseFacts(JSON.stringify(rows));
  await data.settings.set(FACTS_KEY, clean ? JSON.stringify(clean) : '');
  await recordActivity('Edited the Did you know facts', operator);
  revalidatePath('/admin/facts');
  revalidatePath('/');
  redirect('/admin/facts?saved=1');
}

/** Back to the built-in list. */
export async function resetFacts(): Promise<void> {
  const operator = await assertAdmin();
  await getData().settings.set(FACTS_KEY, '');
  await recordActivity('Reset the Did you know facts', operator);
  revalidatePath('/admin/facts');
  revalidatePath('/');
  redirect('/admin/facts?saved=reset');
}
