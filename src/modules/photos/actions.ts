'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { getData } from '@/data';
import { requireAdminApi } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { plainText } from '@/lib/text';
import { SCREEN_KEYS } from '@/modules/big-screen/logic';
import {
  PHOTO_KEYS,
  PHOTO_LAYOUT_INFO,
  resolvePhotoDay,
  resolvePhotoLayout,
  resolveTopCount,
  resolveTopScope,
  MAX_LEADERS,
} from '@/modules/photos/logic';
import { refreshPhotoPreload } from './top-server';
import { readFacesSoon } from '@/modules/faces/reader';
import { forgetImages } from './image-cache';
import { recordActivity } from '@/modules/admins/record';

/**
 * Photo approval. Each checks the session itself: a Server Action is a
 * public endpoint whatever page renders the form.
 */
async function assertAdmin(): Promise<string> {
  const auth = await requireAdminApi();
  if (!auth.ok) throw new Error('Not signed in.');
  if (!getEventConfig().features.photoWall) throw new Error('The photo wall is switched off.');
  return auth.session.operator;
}

function done(): void {
  revalidatePath('/admin/photos');
}

export async function reviewPhoto(formData: FormData): Promise<void> {
  const operator = await assertAdmin();
  const id = plainText(formData.get('id'), 64);
  const decision = formData.get('decision');
  const data = getData();
  // Whatever happens to it, this server stops serving it from memory.
  forgetImages([id]);
  if (decision === 'delete') {
    await data.photos.remove(id);
    await recordActivity('Deleted a photo', operator);
  } else if (decision === 'approved' || decision === 'rejected' || decision === 'pending') {
    await data.photos.setStatus([id], decision, operator);
    if (decision === 'approved') readFacesSoon();
    await recordActivity(
      decision === 'approved' ? 'Approved a photo' : 'Rejected a photo',
      operator,
    );
  }
  done();
}

export async function approveAllWaiting(): Promise<void> {
  const operator = await assertAdmin();
  const data = getData();
  const waiting = await data.photos.list('pending');
  await data.photos.setStatus(
    waiting.map((p) => p.id),
    'approved',
    operator,
  );
  await recordActivity(`Approved ${waiting.length} waiting photos`, operator);
  readFacesSoon();
  done();
}

export async function showSlideshow(): Promise<void> {
  await assertAdmin();
  await getData().settings.set(SCREEN_KEYS.view, 'photos');
  await recordActivity('Put the photo wall on the big screen');
  revalidatePath('/admin/big-screen');
  done();
}

/** Approval first, or straight onto the wall. */
export async function setPhotoModeration(formData: FormData): Promise<void> {
  const operator = await assertAdmin();
  const on = formData.get('mode') === 'on';
  await getData().settings.set(PHOTO_KEYS.moderation, on ? 'on' : 'off');
  await recordActivity(
    on ? 'Turned photo approval on' : 'Turned photo approval off: photos go straight up',
    operator,
  );
  done();
}

/** How the big screen lays the photos out: slideshow, grid or mosaic. */
export async function setPhotoLayout(formData: FormData): Promise<void> {
  const operator = await assertAdmin();
  const layout = resolvePhotoLayout(String(formData.get('layout') ?? ''));
  await getData().settings.set(PHOTO_KEYS.layout, layout);
  // A layout picked here shows everyone's photos; "Leaders only" is a Stage control choice.
  await getData().settings.set(PHOTO_KEYS.topScope, 'all');
  await recordActivity(`Set the photo wall to ${PHOTO_LAYOUT_INFO[layout].title}`, operator);
  revalidatePath('/admin/big-screen');
  done();
}

/** Which day's photos the big screen shows: one day, or all of them. */
export async function setPhotoDay(formData: FormData): Promise<void> {
  const operator = await assertAdmin();
  const day = resolvePhotoDay(
    String(formData.get('day') ?? 'all').slice(0, 40),
    getEventConfig().days,
  );
  await getData().settings.set(PHOTO_KEYS.day, day);
  await recordActivity(`Set the photo wall to ${day === 'all' ? 'all days' : day}`, operator);
  revalidatePath('/admin/big-screen');
  done();
}

/** Stage control: show or hide who shared each photo, on phones and the big screen. */
export async function setPhotoNames(formData: FormData): Promise<void> {
  const operator = await assertAdmin();
  const on = formData.get('names') === 'on';
  await getData().settings.set(PHOTO_KEYS.names, on ? 'on' : 'off');
  await recordActivity(on ? 'Showed photo names' : 'Hid photo names', operator);
  revalidatePath('/admin/big-screen');
  revalidatePath('/admin/photos');
  revalidatePath('/photos');
  done();
}

/** One tap on Stage control: the most liked photos of a day, straight onto the big screen. */
export async function showTopPhotos(formData: FormData): Promise<void> {
  const operator = await assertAdmin();
  const day = resolvePhotoDay(
    String(formData.get('day') ?? 'all').slice(0, 40),
    getEventConfig().days,
  );
  const settings = getData().settings;
  const count = resolveTopCount(String(formData.get('count') ?? ''));
  const scope = resolveTopScope(String(formData.get('scope') ?? ''));
  await settings.set(PHOTO_KEYS.topCount, String(count));
  await settings.set(PHOTO_KEYS.topScope, scope);
  await settings.set(PHOTO_KEYS.day, day);
  await settings.set(PHOTO_KEYS.layout, 'top');
  await settings.set(SCREEN_KEYS.view, 'photos');
  await recordActivity(
    `Put the top ${count} photos${scope === 'leaders' ? ' by the leaders' : ''} of ${day === 'all' ? 'all days' : day} on the big screen`,
    operator,
  );
  revalidatePath('/admin/big-screen');
  done();
}

/**
 * The leaders whose photos "Leaders only" ranks (heads, chiefs and anyone
 * else ticked), and what the big screen calls them.
 */
export async function saveLeaders(formData: FormData): Promise<void> {
  const operator = await assertAdmin();
  const data = getData();
  const known = new Set((await data.attendees.list()).map((a) => a.id));
  const ids = [...new Set(formData.getAll('ids').map((v) => String(v)))]
    .filter((id) => known.has(id))
    .slice(0, MAX_LEADERS);
  const title = plainText(String(formData.get('title') ?? ''))
    .trim()
    .slice(0, 60);
  await data.settings.set(PHOTO_KEYS.leaders, JSON.stringify(ids));
  if (title) await data.settings.set(PHOTO_KEYS.leadersTitle, title);
  else await data.settings.remove(PHOTO_KEYS.leadersTitle);
  // Once the likes are frozen, the projector also loads the leaders' top photos ahead.
  await refreshPhotoPreload();
  await recordActivity(`Chose ${ids.length} leaders for the most liked photos`, operator);
  revalidatePath('/admin/big-screen');
  redirect(`/admin/photos/leaders?saved=${ids.length}`);
}
