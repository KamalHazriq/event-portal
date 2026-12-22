/**
 * Face search on the photo wall (a test feature). Pure, see logic.test.ts.
 *
 * Each face is a list of 512 numbers made on the server by AuraFace, an
 * ArcFace-style model (Apache 2.0). Two faces of the same person point the
 * same way; the angle between them says how alike they are. No photo of a
 * face is kept, only these numbers, and a selfie is never stored at all.
 */

/**
 * One settings row per photo: the faces found in it. "v3" rows hold AuraFace
 * numbers (22 Dec); rows from earlier readings, under OLD_FACE_PREFIXES,
 * are cleared and the photos read again by themselves.
 */
export const FACE_PREFIX = 'faces.v3.';
export const OLD_FACE_PREFIXES = ['faces.photo.', 'faces.v2.'] as const;

/**
 * Faces narrower than this many pixels (in the picture as read, at most
 * 1600 pixels across) are skipped: the back rows of a group shot are too
 * small for the model to tell people apart, and they matched almost anyone.
 */
export const MIN_FACE_PIXELS = 60;
/** How sure the face finder must be that it is a face at all. */
export const MIN_FACE_SCORE = 0.7;

export const DESCRIPTOR_LENGTH = 512;

/** At most this many faces are kept per photo (a big group shot). */
export const MAX_FACES_PER_PHOTO = 40;

/**
 * Distance is 1 minus the cosine of the angle between two faces: 0 is the
 * same picture, about 1 is two strangers. Below SURE the face is almost
 * certainly the same person; up to MAYBE it might be. On test photos (22 Dec)
 * the same person scored 0.42 to 0.64 and strangers 0.76 or more.
 */
export const SURE = 0.62;
export const MAYBE = 0.7;

export type Descriptor = number[];

/** A real descriptor: 512 finite numbers of a sensible size. */
export function isDescriptor(value: unknown): value is Descriptor {
  return (
    Array.isArray(value) &&
    value.length === DESCRIPTOR_LENGTH &&
    value.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 10)
  );
}

/** Stored with four decimals: plenty for matching, about 4 KB a face. */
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

/** 1 minus the cosine of the angle between two faces (0 to 2). */
export function distance(a: Descriptor, b: Descriptor): number {
  let dot = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    aa += x * x;
    bb += y * y;
  }
  if (!aa || !bb) return 2;
  return 1 - dot / Math.sqrt(aa * bb);
}

/** The same face, scaled to length 1. */
export function normalise(face: ArrayLike<number>): Descriptor {
  let sum = 0;
  for (let i = 0; i < face.length; i++) sum += face[i]! * face[i]!;
  const len = Math.sqrt(sum) || 1;
  return Array.from(face, (n) => n / len);
}

export type Point = { x: number; y: number };

/**
 * Where the eyes, nose tip and mouth corners sit in the 112 x 112 face
 * picture the model was trained on (the standard ArcFace layout). The eye on
 * the left of the picture comes first.
 */
export const FACE_LAYOUT: readonly Point[] = [
  { x: 38.2946, y: 51.6963 },
  { x: 73.5318, y: 51.5014 },
  { x: 56.0252, y: 71.7366 },
  { x: 41.5493, y: 92.3655 },
  { x: 70.7299, y: 92.2041 },
];
export const FACE_SIZE = 112;

/** The five points above, from the usual 68 face landmarks. */
export function fivePoints(landmarks68: readonly Point[]): Point[] {
  const mean = (from: number, to: number): Point => {
    let x = 0;
    let y = 0;
    for (let i = from; i <= to; i++) {
      x += landmarks68[i]!.x;
      y += landmarks68[i]!.y;
    }
    const n = to - from + 1;
    return { x: x / n, y: y / n };
  };
  return [mean(36, 41), mean(42, 47), landmarks68[30]!, landmarks68[48]!, landmarks68[54]!];
}

/**
 * The turn, scale and shift (no mirroring) that best moves `from` onto `to`,
 * as [a, b, tx, ty]: x' = a x - b y + tx, y' = b x + a y + ty.
 */
export function similarity(
  from: readonly Point[],
  to: readonly Point[],
): [number, number, number, number] {
  const n = from.length;
  let fx = 0;
  let fy = 0;
  let tx = 0;
  let ty = 0;
  for (let i = 0; i < n; i++) {
    fx += from[i]!.x / n;
    fy += from[i]!.y / n;
    tx += to[i]!.x / n;
    ty += to[i]!.y / n;
  }
  let dot = 0;
  let cross = 0;
  let norm = 0;
  for (let i = 0; i < n; i++) {
    const x = from[i]!.x - fx;
    const y = from[i]!.y - fy;
    const u = to[i]!.x - tx;
    const v = to[i]!.y - ty;
    dot += x * u + y * v;
    cross += x * v - y * u;
    norm += x * x + y * y;
  }
  const a = norm ? dot / norm : 1;
  const b = norm ? cross / norm : 0;
  return [a, b, tx - (a * fx - b * fy), ty - (b * fx + a * fy)];
}

/**
 * Cuts one face out of an RGB picture, turned upright and scaled to the
 * model's 112 x 112 layout, as the numbers the model reads: red, green and
 * blue planes, each pixel moved to -1..1.
 */
export function alignFace(
  rgb: Uint8Array,
  width: number,
  height: number,
  points: readonly Point[],
): Float32Array {
  const [a, b, tx, ty] = similarity(points, FACE_LAYOUT);
  // The way back: from a pixel of the face picture to the photo.
  const det = a * a + b * b || 1;
  const ia = a / det;
  const ib = -b / det;
  const plane = FACE_SIZE * FACE_SIZE;
  const out = new Float32Array(3 * plane);
  for (let v = 0; v < FACE_SIZE; v++) {
    for (let u = 0; u < FACE_SIZE; u++) {
      const dx = u - tx;
      const dy = v - ty;
      const x = ia * dx - ib * dy;
      const y = ib * dx + ia * dy;
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const wx = x - x0;
      const wy = y - y0;
      for (let c = 0; c < 3; c++) {
        const at = (xx: number, yy: number): number =>
          xx < 0 || yy < 0 || xx >= width || yy >= height ? 0 : rgb[(yy * width + xx) * 3 + c]!;
        const value =
          at(x0, y0) * (1 - wx) * (1 - wy) +
          at(x0 + 1, y0) * wx * (1 - wy) +
          at(x0, y0 + 1) * (1 - wx) * wy +
          at(x0 + 1, y0 + 1) * wx * wy;
        out[c * plane + v * FACE_SIZE + u] = (value - 127.5) / 127.5;
      }
    }
  }
  return out;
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
