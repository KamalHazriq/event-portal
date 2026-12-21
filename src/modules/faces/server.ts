/**
 * Face search, server side. A test feature: it only runs where
 * ALLOW_FACE_SEARCH=true, so the live portal is unchanged until the
 * organiser decides. Faces are biometric data: see docs/FACE-SEARCH.md.
 */
import { getData } from '@/data';

import { FACE_PREFIX, OLD_FACE_PREFIXES, parseFaces, type Descriptor } from './logic';

export function faceSearchAllowed(): boolean {
  return process.env.ALLOW_FACE_SEARCH === 'true';
}

/** Every photo's faces, keyed by photo id. A photo with no faces maps to []. */
export async function loadFaceIndex(): Promise<Map<string, Descriptor[]>> {
  const rows = await getData().settings.getAll({ prefix: FACE_PREFIX });
  return new Map(rows.map((r) => [r.key.slice(FACE_PREFIX.length), parseFaces(r.value)]));
}

export type FaceStatus = {
  /** Photos on the wall. */
  photos: number;
  /** Of those, how many have been read for faces. */
  read: number;
  /** Faces found across them. */
  faces: number;
  /** Approved photos not read yet, oldest first. */
  todo: string[];
};

export async function faceStatus(): Promise<FaceStatus> {
  const [photos, index] = await Promise.all([getData().photos.list('approved'), loadFaceIndex()]);
  const onWall = [...photos].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  let faces = 0;
  let read = 0;
  for (const p of onWall) {
    const found = index.get(p.id);
    if (!found) continue;
    read++;
    faces += found.length;
  }
  return {
    photos: onWall.length,
    read,
    faces,
    todo: onWall.filter((p) => !index.has(p.id)).map((p) => p.id),
  };
}

/** Removes every stored face. Returns how many photos had faces kept. */
export async function deleteAllFaces(): Promise<number> {
  const data = getData();
  const rows = await data.settings.getAll({ prefix: FACE_PREFIX });
  for (const r of rows) await data.settings.remove(r.key);
  await clearOldFaces();
  return rows.length;
}

/** Clears faces kept by an earlier way of reading; the photos are read again. */
export async function clearOldFaces(): Promise<void> {
  const data = getData();
  for (const prefix of OLD_FACE_PREFIXES) {
    for (const r of await data.settings.getAll({ prefix })) await data.settings.remove(r.key);
  }
}
