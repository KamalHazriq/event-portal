/**
 * Likes and comments on the photo wall. A comment is an ordinary comment
 * stored against the id "photo:<photo id>", so it follows the same approval
 * switch and shows in the secretariat's Comments list. A like is one phone,
 * once, in the PhotoLike table.
 *
 * Server only.
 */
import { getData } from '@/data';

export const PHOTO_SESSION_PREFIX = 'photo:';
export const PHOTO_LIKE_PREFIX = 'photolike.';

export const photoSessionId = (photoId: string): string => `${PHOTO_SESSION_PREFIX}${photoId}`;
export const isPhotoSession = (sessionId: string): boolean =>
  sessionId.startsWith(PHOTO_SESSION_PREFIX);

function parseLikers(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Likes used to be kept as a list of phones in one settings row per photo,
 * where two likes at the same moment could overwrite each other. They now
 * have their own table. Any old rows are moved over once per server copy,
 * then removed. Safe to run twice: a like that is already there is skipped.
 */
let carried: Promise<void> | null = null;
function carryOverOldLikes(): Promise<void> {
  carried ??= (async () => {
    const data = getData();
    const rows = await data.settings.getAll({ prefix: PHOTO_LIKE_PREFIX });
    for (const row of rows) {
      const photoId = row.key.slice(PHOTO_LIKE_PREFIX.length);
      for (const deviceId of parseLikers(row.value)) {
        await data.photos.like(photoId, deviceId).catch(() => false);
      }
      await data.settings.remove(row.key);
    }
  })().catch(() => {
    carried = null; // Try again on the next request.
  });
  return carried;
}

/**
 * This phone and every other phone signed in as the same person, so a like
 * made on one shows (and can be taken back) on the others.
 */
async function samePersonDevices(deviceId: string): Promise<string[]> {
  const data = getData();
  const owner = await data.players.ownerOf(deviceId).catch(() => null);
  if (!owner) return [deviceId];
  const links = await data.players.links().catch(() => []);
  const ids = new Set([deviceId]);
  for (const link of links) if (link.attendeeId === owner) ids.add(link.deviceId);
  return [...ids];
}

async function likedByAny(deviceIds: string[]): Promise<Set<string>> {
  const data = getData();
  const lists = await Promise.all(deviceIds.map((id) => data.photos.likedBy(id)));
  return new Set(lists.flat());
}

/** One like per person. Returns false when they had already liked it. */
export async function likePhoto(
  photoId: string,
  deviceId: string,
): Promise<{ counted: boolean; likes: number }> {
  await carryOverOldLikes();
  const data = getData();
  const devices = await samePersonDevices(deviceId);
  const already = devices.length > 1 && (await likedByAny(devices)).has(photoId);
  const counted = already ? false : await data.photos.like(photoId, deviceId);
  const likes = (await data.photos.likeCounts()).get(photoId) ?? 0;
  return { counted, likes };
}

/** Takes this person's like back, from every phone they use; returns the new count. */
export async function unlikePhoto(
  photoId: string,
  deviceId: string,
): Promise<{ counted: boolean; likes: number }> {
  await carryOverOldLikes();
  const data = getData();
  const devices = await samePersonDevices(deviceId);
  const results = await Promise.all(devices.map((id) => data.photos.unlike(photoId, id)));
  const likes = (await data.photos.likeCounts()).get(photoId) ?? 0;
  return { counted: results.some(Boolean), likes };
}

/** Likes per photo, and which of them this person has liked (on any of their phones). */
export async function photoLikes(
  deviceId: string | null,
): Promise<{ counts: Map<string, number>; mine: Set<string> }> {
  await carryOverOldLikes();
  const data = getData();
  const [counts, mine] = await Promise.all([
    data.photos.likeCounts(),
    deviceId ? samePersonDevices(deviceId).then(likedByAny) : Promise.resolve(new Set<string>()),
  ]);
  return { counts, mine };
}
