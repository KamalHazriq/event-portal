/**
 * Face search on the photo wall (a test feature). Pure, see logic.test.ts.
 *
 * Each face is a list of 128 numbers made by the face model in the browser.
 * Two faces of the same person give lists that are close together; the
 * distance between them says how alike they are. No photo of a face is kept,
 * only these numbers, and a selfie's numbers are never stored at all.
 */

/** One settings row per photo: the faces found in it. */
export const FACE_PREFIX = 'faces.photo.';

export const DESCRIPTOR_LENGTH = 128;

/** At most this many faces are kept per photo (a big group shot). */
export const MAX_FACES_PER_PHOTO = 40;

/**
 * Below SURE the face is almost certainly the same person; up to MAYBE it
 * might be. 0.6 is the model's own advice; SURE is stricter, so look-alikes
 * only show under "Might be you".
 */
export const SURE = 0.45;
export const MAYBE = 0.6;

export type Descriptor = number[];

/** A real descriptor: 128 finite numbers of a sensible size. */
export function isDescriptor(value: unknown): value is Descriptor {
  return (
    Array.isArray(value) &&
    value.length === DESCRIPTOR_LENGTH &&
    value.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 10)
  );
}

/** Stored with four decimals: plenty for matching, about 1 KB a face. */
export function encodeFaces(faces: Descriptor[]): string {
  return JSON.stringify(
    faces.slice(0, MAX_FACES_PER_PHOTO).map((f) => f.map((n) => Math.round(n * 1e4) / 1e4)),
  );
}

/** The faces of one photo, or none if the row is damaged. */
export function parseFaces(value: string | null | undefined): Descriptor[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter(isDescriptor) : [];
  } catch {
    return [];
  }
}

export function distance(a: Descriptor, b: Descriptor): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    sum += d * d;
  }
  return Math.sqrt(sum);
}

export type FaceMatch = { photoId: string; distance: number; sure: boolean };

/**
 * The photos with a face close to the selfie, closest first. A photo counts
 * once, by its closest face.
 */
export function matchPhotos(
  selfie: Descriptor,
  index: Iterable<[photoId: string, faces: Descriptor[]]>,
  limits = { sure: SURE, maybe: MAYBE },
): FaceMatch[] {
  const matches: FaceMatch[] = [];
  for (const [photoId, faces] of index) {
    let best = Infinity;
    for (const face of faces) best = Math.min(best, distance(selfie, face));
    if (best <= limits.maybe) {
      matches.push({ photoId, distance: best, sure: best <= limits.sure });
    }
  }
  return matches.sort((a, b) => a.distance - b.distance);
}
