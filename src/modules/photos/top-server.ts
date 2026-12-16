/**
 * The "Most liked photos" screen, server side: who the leaders are, the like
 * counts kept at the freeze, and the photos the projector loads ahead.
 *
 * Server only.
 */
import { getData } from '@/data';
import { getEventConfig } from '@/lib/config';
import { wallClockInZone } from '@/lib/time';

import {
  parseFrozenLikes,
  parseIdList,
  PHOTO_KEYS,
  photoDayOf,
  photosToPreload,
  serialiseLikes,
} from './logic';
import { photoLikes } from './social';

/** The chosen leaders' attendee ids. */
export async function readLeaders(): Promise<string[]> {
  return parseIdList(await getData().settings.get(PHOTO_KEYS.leaders));
}

/** The phones the chosen leaders signed in on: their photos came from these. */
export async function leaderDevices(leaders?: string[]): Promise<Set<string>> {
  const ids = new Set(leaders ?? (await readLeaders()));
  if (ids.size === 0) return new Set();
  const links = await getData().players.links();
  return new Set(links.filter((l) => ids.has(l.attendeeId)).map((l) => l.deviceId));
}

/** Like counts saved at the freeze, or null while the likes count live. */
export async function readFrozenLikes(): Promise<Map<string, number> | null> {
  return parseFrozenLikes(await getData().settings.get(PHOTO_KEYS.frozenLikes));
}

/** The photo ids the projector should load ahead (none while the likes count live). */
export async function readPreload(): Promise<string[]> {
  return parseIdList(await getData().settings.get(PHOTO_KEYS.preload));
}

/** Works out again which photos the projector loads ahead, from the frozen likes. */
export async function refreshPhotoPreload(): Promise<void> {
  const data = getData();
  const counts = await readFrozenLikes();
  if (!counts) {
    await data.settings.remove(PHOTO_KEYS.preload);
    return;
  }
  const config = getEventConfig();
  const [approved, devices] = await Promise.all([data.photos.list('approved'), leaderDevices()]);
  const ids = photosToPreload(
    approved.map((p) => ({
      id: p.id,
      deviceId: p.deviceId,
      day: photoDayOf(
        wallClockInZone(config.event.timezone, new Date(p.createdAt)).date,
        config.days,
      ),
    })),
    counts,
    config.days.map((d) => d.id),
    devices,
  );
  await data.settings.set(PHOTO_KEYS.preload, JSON.stringify(ids));
}

/**
 * Keeps the like counts as they are now, with the points freeze, so the most
 * liked photos stay as they were. Likes after this still show on phones but
 * no longer move the ranking. Does nothing when they are already frozen.
 */
export async function freezePhotoLikes(): Promise<void> {
  const data = getData();
  if (!(await readFrozenLikes())) {
    const { counts } = await photoLikes(null);
    await data.settings.set(PHOTO_KEYS.frozenLikes, serialiseLikes(counts));
  }
  await refreshPhotoPreload();
}

export async function unfreezePhotoLikes(): Promise<void> {
  const data = getData();
  await data.settings.remove(PHOTO_KEYS.frozenLikes);
  await data.settings.remove(PHOTO_KEYS.preload);
}
