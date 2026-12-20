/**
 * The photo wall (an extra from the brief). Pure functions, see logic.test.ts.
 *
 * Attendees' phones shrink each photo before it is sent (see compress.ts),
 * so the server only has to check what arrives: that it really is a JPEG,
 * and of a sensible size. There is no limit per phone: share as many as you
 * like (a rate limit in the upload route still stops a runaway script).
 */

export const PHOTO_LIMITS = {
  /** Longest side after shrinking in the browser. */
  /** Sharp on a 1080p projector, with room to spare. */
  longestSide: 2048,
  /** Tiles on the wall are up to a quarter of the screen wide. */
  thumbLongestSide: 900,
  /** Generous ceilings, well above what the browser produces. */
  maxImageBytes: 3_500_000,
  maxThumbBytes: 700_000,
  maxDimension: 2100,
  /** Captions past this many characters get a gentle warning, not a stop. */
  softCaption: 120,
  maxCaption: 500,
} as const;

/**
 * Higher quality, used only when photos live in object storage (S3 or
 * Firebase Storage) and not in the database: about 3200 px and a gentler
 * compression, roughly 2 to 3 MB a photo. The wall still shows small
 * thumbnails, so the screen and the phones stay as fast.
 */
export const HIGH_QUALITY = {
  longestSide: 3200,
  quality: 0.92,
  maxImageBytes: 9_000_000,
  maxDimension: 3300,
} as const;

/** How long each photo stays up in the big screen slideshow. */
export const SLIDE_MS = 8_000;

/**
 * Reads the width and height out of a JPEG's header, or null if the bytes are
 * not a JPEG. Checking the bytes, not the file name or the type the browser
 * claims, is what stops anything else being stored and served as a photo.
 */
export function jpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    return null;
  }
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1] as number;
    // Padding bytes between segments.
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    // Markers with no length.
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const length = ((bytes[i + 2] as number) << 8) | (bytes[i + 3] as number);
    if (length < 2) return null;
    // Start of frame: baseline, extended, progressive (C0 to CF, except the
    // three that are not frames).
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const height = ((bytes[i + 5] as number) << 8) | (bytes[i + 6] as number);
      const width = ((bytes[i + 7] as number) << 8) | (bytes[i + 8] as number);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    // Start of scan without a frame first means a broken file.
    if (marker === 0xda) return null;
    i += 2 + length;
  }
  return null;
}

export type UploadProblem =
  | 'not-a-photo'
  | 'too-big'
  | 'too-many'
  | 'switched-off'
  | 'rate-limited'
  | 'caption-needed'
  | 'failed';

/** Checks one upload. Returns the photo's size, or the reason it is refused. */
export function checkUpload(
  input: {
    image: Uint8Array;
    thumbnail: Uint8Array;
  },
  high = false,
): { ok: true; width: number; height: number } | { ok: false; problem: UploadProblem } {
  const maxBytes = high ? HIGH_QUALITY.maxImageBytes : PHOTO_LIMITS.maxImageBytes;
  const maxSide = high ? HIGH_QUALITY.maxDimension : PHOTO_LIMITS.maxDimension;
  if (
    input.image.byteLength > maxBytes ||
    input.thumbnail.byteLength > PHOTO_LIMITS.maxThumbBytes
  ) {
    return { ok: false, problem: 'too-big' };
  }
  const size = jpegSize(input.image);
  if (!size || !jpegSize(input.thumbnail)) return { ok: false, problem: 'not-a-photo' };
  if (size.width > maxSide || size.height > maxSide) {
    return { ok: false, problem: 'too-big' };
  }
  return { ok: true, ...size };
}

export function uploadMessage(problem: UploadProblem): string {
  switch (problem) {
    case 'not-a-photo':
      return 'That file is not a photo the portal can use. Try another one.';
    case 'too-big':
      return 'That photo is too large, even after shrinking. Try another one.';
    case 'too-many':
      return 'You have shared many photos in a short time. Please wait a moment, then try again.';
    case 'switched-off':
      return 'The photo wall is not open right now.';
    case 'rate-limited':
      return 'Too many photos were sent at once. Please wait a minute and try again.';
    case 'caption-needed':
      return 'Every photo needs a caption. Write a few words about it, then share.';
    case 'failed':
      return 'The photo did not arrive. Check your connection and try again.';
    default: {
      const unreachable: never = problem;
      return String(unreachable);
    }
  }
}

/** The fitted size for a longest side, keeping the shape. Never enlarges. */
export function fitWithin(
  width: number,
  height: number,
  longest: number,
): { width: number; height: number } {
  const scale = Math.min(1, longest / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** File names inside the zip of approved photos: photo-001.jpg and so on. */
/**
 * Photos per zip when the download is split into parts. Photos are about
 * 2–3 MB each since the sharp photos (15 Dec), so 8 make about 16–24 MB and
 * a part stays under the 32 MB the hosting allows in one reply.
 */
export const PHOTOS_PER_ZIP = 8;

/** Parts 1..n for `count` photos (none when one zip is enough). */
export function zipParts(count: number): { part: number; from: number; to: number }[] {
  if (count <= PHOTOS_PER_ZIP) return [];
  const parts = [];
  for (let start = 0; start < count; start += PHOTOS_PER_ZIP) {
    parts.push({
      part: parts.length + 1,
      from: start + 1,
      to: Math.min(start + PHOTOS_PER_ZIP, count),
    });
  }
  return parts;
}

/** The part asked for in `?part=`, or null for every photo. */
export function resolveZipPart(value: string | null): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? n : null;
}

/**
 * Approved photos in zip order: oldest first, then by id, so the zip and the
 * Excel report always give each photo the same number.
 */
export function zipOrder<T extends { id: string; createdAt: string; status: string }>(
  photos: T[],
): T[] {
  return photos
    .filter((p) => p.status === 'approved')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

export function zipName(index: number): string {
  return `photo-${String(index + 1).padStart(3, '0')}.jpg`;
}

/**
 * Every approved photo with its file name (photo-001.jpg, numbered as in the
 * zips and the report), for saving into a folder. `keep` narrows it (one
 * day) without changing anyone's number.
 */
export function folderPhotos<
  T extends { id: string; createdAt: string; status: string; caption: string },
>(
  photos: T[],
  sentLabel: (createdAt: string) => string,
  keep: (photo: T) => boolean = () => true,
): { id: string; name: string; caption: string; sent: string }[] {
  return zipOrder(photos)
    .map((p, i) => ({ photo: p, name: zipName(i) }))
    .filter(({ photo }) => keep(photo))
    .map(({ photo, name }) => ({
      id: photo.id,
      name,
      caption: photo.caption,
      sent: sentLabel(photo.createdAt),
    }));
}

/* ---------------------------------------------------- the wall's settings */

export const PHOTO_KEYS = {
  /** "off" puts new photos straight on the wall, without approval. */
  moderation: 'photos.moderation',
  /** How the big screen lays the photos out. */
  layout: 'photos.layout',
  /** Which day's photos the big screen shows: a day id, or "all". */
  day: 'photos.day',
  /** "on" shows who shared each photo to attendees and on the big screen. */
  names: 'photos.names',
  /** How many the "Top" layout shows: 3, 5 or 10. */
  topCount: 'photos.topCount',
  /** Whose photos the "Top" layout ranks: "all", or "leaders" for the chosen leaders only. */
  topScope: 'photos.topScope',
  /** The chosen leaders (heads, chiefs and others), as a JSON list of attendee ids. */
  leaders: 'photos.leaders',
  /** What the big screen calls them: "Top 5 Most Liked Photos by <this>". */
  leadersTitle: 'photos.leadersTitle',
  /** Like counts saved when the points were frozen: JSON { photoId: likes }. */
  frozenLikes: 'photos.frozenLikes',
  /** Photo ids the projector loads ahead, so the most liked photos show at once. */
  preload: 'photos.preload',
} as const;

export const TOP_SCOPES = ['all', 'leaders'] as const;
export type TopScope = (typeof TOP_SCOPES)[number];

export function resolveTopScope(stored: string | null): TopScope {
  return stored === 'leaders' ? 'leaders' : 'all';
}

export const DEFAULT_LEADERS_TITLE = 'Our Leaders';
export const MAX_LEADERS = 200;

/** What the big screen calls the leaders; the default when nothing was typed. */
export function resolveLeadersTitle(stored: string | null): string {
  const title = (stored ?? '').trim();
  return title || DEFAULT_LEADERS_TITLE;
}

/** A stored JSON list of ids: only non-empty strings, no repeats. Anything else is an empty list. */
export function parseIdList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter((v): v is string => typeof v === 'string' && v.length > 0))];
  } catch {
    return [];
  }
}

/** Like counts saved at the freeze, or null when the likes are not frozen. */
export function parseFrozenLikes(raw: string | null | undefined): Map<string, number> | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const counts = new Map<string, number>();
    for (const [id, n] of Object.entries(value as Record<string, unknown>)) {
      if (typeof n === 'number' && Number.isFinite(n) && n > 0) counts.set(id, Math.floor(n));
    }
    return counts;
  } catch {
    return null;
  }
}

/** Like counts as stored at the freeze: only photos with at least one like. */
export function serialiseLikes(counts: Map<string, number>): string {
  const out: Record<string, number> = {};
  for (const [id, n] of counts) if (n > 0) out[id] = n;
  return JSON.stringify(out);
}

/**
 * Every photo the "Most liked photos" buttons could put on the big screen:
 * the top 10 of every day and of all days, for everyone and for the leaders.
 * Most liked first, no repeats. The projector loads these ahead.
 */
export function photosToPreload<T extends { id: string; deviceId: string; day: string }>(
  photos: T[],
  counts: Map<string, number>,
  days: string[],
  leaderDevices: Set<string>,
  count = 10,
): string[] {
  const ranked = (list: T[]) =>
    topPhotos(
      list.map((p) => ({ id: p.id, likes: counts.get(p.id) ?? 0 })),
      count,
    ).map((p) => p.id);
  const ids: string[] = [];
  for (const group of [photos, photos.filter((p) => leaderDevices.has(p.deviceId))]) {
    ids.push(...ranked(group));
    for (const day of days) ids.push(...ranked(group.filter((p) => p.day === day)));
  }
  return [...new Set(ids)];
}

/** The choices for the "Top" layout on Stage control. */
export const TOP_COUNTS = [3, 5, 10] as const;

/** The stored number of top photos, or 3. */
export function resolveTopCount(stored: string | null): number {
  const n = Number(stored);
  return (TOP_COUNTS as readonly number[]).includes(n) ? n : 3;
}

/** Names of who shared each photo are hidden unless Stage control turned them on. */
export function photoNamesShown(stored: string | null): boolean {
  return stored === 'on';
}

export function moderationOn(stored: string | null): boolean {
  return stored !== 'off';
}

export const PHOTO_LAYOUTS = ['slideshow', 'grid', 'mosaic', 'top'] as const;
export type PhotoLayout = (typeof PHOTO_LAYOUTS)[number];

export const PHOTO_LAYOUT_INFO: Record<PhotoLayout, { title: string; description: string }> = {
  slideshow: {
    title: 'Slideshow',
    description: 'One photo at a time, full screen, a new one every 8 seconds.',
  },
  grid: {
    title: 'Scrolling wall',
    description:
      'Every photo in four columns drifting slowly down, each in its own shape, round and round.',
  },
  mosaic: {
    title: 'Mosaic',
    description:
      'One photo large with eight smaller around it, turning to the next nine every 12 seconds.',
  },
  top: {
    title: 'Top 3',
    description:
      'The three most liked photos side by side, first place in the middle. Pick a day to show that day’s best.',
  },
};

/** The most liked photos first; equal likes keep the earlier photo first. */
export function topPhotos<T extends { likes?: number }>(photos: T[], count = 3): T[] {
  return photos
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => (p.likes ?? 0) > 0)
    .sort((a, b) => (b.p.likes ?? 0) - (a.p.likes ?? 0) || b.i - a.i)
    .slice(0, count)
    .map(({ p }) => p);
}

export function resolvePhotoLayout(stored: string | null): PhotoLayout {
  return (PHOTO_LAYOUTS as readonly string[]).includes(stored ?? '')
    ? (stored as PhotoLayout)
    : 'slideshow';
}

/** How many photos each layout shows at once. */
/**
 * How many photos the wall loads. The grid and mosaic show a page at a time
 * and turn the page every few seconds, so every photo gets its turn.
 */
export const LAYOUT_COUNT: Record<PhotoLayout, number> = {
  slideshow: 300,
  grid: 300,
  mosaic: 300,
  top: 3,
};

/** Photos on one page of the grid, and of the mosaic (one large and eight). */
export const GRID_PAGE = 12;
export const MOSAIC_PAGE = 9;
/** How long each page of the wall stays up. */
export const WALL_PAGE_MS = 12_000;

/** The photos on one page, turning over every page in order. */
export function wallPage<T>(
  items: T[],
  size: number,
  tick: number,
): { items: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const page = ((tick % pages) + pages) % pages;
  return { items: items.slice(page * size, page * size + size), page, pages };
}

/** How long a newly arrived photo stays up large before it joins the wall. */
export const NEW_PHOTO_MS = 6_000;
/** At most this many wait their turn to pop up; the rest just join the wall. */
export const NEW_PHOTO_QUEUE = 12;

/**
 * How long a new photo stays up large, shorter while others wait behind it:
 * one on its own gets six seconds, a burst moves along at two and a half,
 * so twenty sent at once do not hold the screen for two minutes.
 */
export function newPhotoMs(waiting: number): number {
  if (waiting <= 0) return NEW_PHOTO_MS;
  if (waiting <= 3) return 4_000;
  return 2_500;
}

/**
 * Columns and rows for the projector grid, so a few photos fill the screen
 * instead of sitting small in one corner. Up to twelve, four across.
 */
export function gridShape(count: number): { columns: number; rows: number } {
  if (count <= 1) return { columns: 1, rows: 1 };
  if (count === 2) return { columns: 2, rows: 1 };
  if (count <= 4) return { columns: 2, rows: 2 };
  if (count <= 6) return { columns: 3, rows: 2 };
  if (count <= 9) return { columns: 3, rows: 3 };
  return { columns: 4, rows: 3 };
}

/** Mosaic needs a few photos around the big one; below this it shows the grid. */
export const MOSAIC_MIN = 5;

/**
 * The days a photo can be filed under: Day 0 for anything sent before the
 * first event day (arrival, set-up), then each event day by its date in the
 * event's time zone. Anything after the last day stays with the last day.
 */
export const PHOTO_DAY_BEFORE = 'day-0';

export function photoDayOptions(
  days: { id: string; label: string }[],
): { id: string; label: string }[] {
  return [
    { id: 'all', label: 'All days' },
    { id: PHOTO_DAY_BEFORE, label: 'Day 0' },
    ...days.map((d) => ({ id: d.id, label: d.label })),
  ];
}

/** Which day a photo belongs to, from the date it was sent ("YYYY-MM-DD"). */
export function photoDayOf(sentDate: string, days: { id: string; date: string }[]): string {
  const first = days[0];
  if (!first || sentDate < first.date) return PHOTO_DAY_BEFORE;
  let found = first.id;
  for (const d of days) if (d.date <= sentDate) found = d.id;
  return found;
}

/** Whether a stored choice is one we know; anything else means all days. */
export function resolvePhotoDay(stored: string | null, days: { id: string }[]): string {
  if (stored === PHOTO_DAY_BEFORE || days.some((d) => d.id === stored)) return stored as string;
  return 'all';
}
