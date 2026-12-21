/**
 * Face search on the photo wall (a test feature). Pure, see logic.test.ts.
 *
 * Each face is a list of 128 numbers made by the face model in the browser.
 * Two faces of the same person give lists that are close together; the
 * distance between them says how alike they are. No photo of a face is kept,
 * only these numbers, and a selfie's numbers are never stored at all.
 */

/**
 * One settings row per photo: the faces found in it. The "v2" rows skip
 * faces too small to read well (22 Dec); rows from the first reading, under
 * OLD_FACE_PREFIXES, are cleared and the photos read again by themselves.
 */
export const FACE_PREFIX = 'faces.v2.';
export const OLD_FACE_PREFIXES = ['faces.photo.'] as const;

/**
 * Faces narrower than this many pixels (in the picture as read, at most
 * 1600 pixels across) are skipped: the back rows of a group shot are too
 * small for the model to tell people apart, and they matched almost anyone.
 */
export const MIN_FACE_PIXELS = 60;
/** How sure the face finder must be that it is a face at all. */
export const MIN_FACE_SCORE = 0.7;

export const DESCRIPTOR_LENGTH = 128;

/** At most this many faces are kept per photo (a big group shot). */
export const MAX_FACES_PER_PHOTO = 40;

/**
 * Below SURE the face is almost certainly the same person; up to MAYBE it
 * might be. The model's own advice is 0.6, but among about 70 colleagues
 * that let look-alikes through (21 Dec), so both are much stricter.
 */
export const SURE = 0.42;
export const MAYBE = 0.48;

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

/**
 * A decoded RGB picture made smaller, so its longest side is at most
 * maxSide. Each new pixel is the average of the block it covers. A picture
 * already small enough comes back as it is.
 */
export function shrinkRgb(
  rgb: Uint8Array,
  width: number,
  height: number,
  maxSide: number,
): { rgb: Uint8Array; width: number; height: number } {
  const scale = maxSide / Math.max(width, height);
  if (scale >= 1) return { rgb, width, height };
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const out = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor((y * height) / h);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * height) / h));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * width) / w);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * width) / w));
      let r = 0;
      let g = 0;
      let b = 0;
      for (let yy = y0; yy < y1; yy++) {
        let i = (yy * width + x0) * 3;
        for (let xx = x0; xx < x1; xx++) {
          r += rgb[i]!;
          g += rgb[i + 1]!;
          b += rgb[i + 2]!;
          i += 3;
        }
      }
      const n = (y1 - y0) * (x1 - x0);
      const o = (y * w + x) * 3;
      out[o] = Math.round(r / n);
      out[o + 1] = Math.round(g / n);
      out[o + 2] = Math.round(b / n);
    }
  }
  return { rgb: out, width: w, height: h };
}
