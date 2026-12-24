/**
 * Posters and PDF handouts the secretariat upload for attendees. Slides are
 * never uploaded: they are sensitive, so they stay as company links.
 *
 * Pure functions only. See logic.test.ts.
 */

export const UPLOAD_LIMITS = {
  /** Under the 10 MB the request layer accepts. */
  maxFileBytes: 8 * 1024 * 1024,
  /** Room for a poster and slides per session, speaker photos and handouts. */
  maxFiles: 150,
} as const;

export type UploadKind = { mime: string; extension: string; label: string };

const KINDS: { mime: string; extension: string; label: string; magic: number[] }[] = [
  { mime: 'application/pdf', extension: 'pdf', label: 'PDF', magic: [0x25, 0x50, 0x44, 0x46] },
  { mime: 'image/png', extension: 'png', label: 'Image', magic: [0x89, 0x50, 0x4e, 0x47] },
  { mime: 'image/jpeg', extension: 'jpg', label: 'Image', magic: [0xff, 0xd8, 0xff] },
];

/** What the file really is, from its first bytes, not its name. Null: not allowed. */
export function detectUpload(bytes: Uint8Array): UploadKind | null {
  for (const kind of KINDS) {
    if (kind.magic.every((b, i) => bytes[i] === b)) {
      return { mime: kind.mime, extension: kind.extension, label: kind.label };
    }
  }
  // WebP: "RIFF" .... "WEBP"
  const riff = [0x52, 0x49, 0x46, 0x46].every((b, i) => bytes[i] === b);
  const webp = [0x57, 0x45, 0x42, 0x50].every((b, i) => bytes[i + 8] === b);
  if (riff && webp) return { mime: 'image/webp', extension: 'webp', label: 'Image' };
  return null;
}

/** A file name safe for a download header: letters, digits, dot, dash. */
export function safeFileName(name: string, extension: string): string {
  const base =
    name
      .replace(/\.[A-Za-z0-9]{1,5}$/, '')
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9._-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^[-.]+|[-.]+$/g, '')
      .slice(0, 60) || 'file';
  return `${base}.${extension}`;
}

/** The address an uploaded file is served from. */
export function uploadUrl(id: string): string {
  return `/files/${id}`;
}

/** The id in an uploaded file's address, or null for any other link. */
export function uploadIdFromUrl(url: string): string | null {
  const match = /^\/files\/([A-Za-z0-9_-]{6,40})$/.exec(url);
  return match?.[1] ?? null;
}

/** "1.2 MB", "340 KB". */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Where to attach a new upload: a session's poster, a file under one
 * resource, or nowhere (just stored, to copy its link).
 */
export type UploadTarget =
  | { kind: 'session'; id: string }
  | { kind: 'resource'; id: string }
  /** One file row of a resource, by its place in the list (one marked soon). */
  | { kind: 'file'; id: string; index: number }
  /** A speaker's photo, for the Speakers page. */
  | { kind: 'speaker'; id: string }
  /** One more summary poster for a session, named by the upload's title (such as "Group B"). */
  | { kind: 'poster'; id: string }
  /** A session's slides, as a PDF, for its "Open the slides" button. */
  | { kind: 'slides'; id: string }
  /** The team photo on the whole-summit feedback thank-you screen (id "event"). */
  | { kind: 'thanks'; id: string }
  | { kind: 'none' };

export function parseTarget(value: unknown): UploadTarget {
  const text = String(value ?? '');
  const file = /^file:([A-Za-z0-9_-]{1,64}):(\d{1,2})$/.exec(text);
  if (file) return { kind: 'file', id: file[1] ?? '', index: Number(file[2]) };
  const match = /^(session|poster|resource|speaker|slides|thanks):([A-Za-z0-9_-]{1,64})$/.exec(
    text,
  );
  if (!match) return { kind: 'none' };
  return {
    kind: match[1] as 'session' | 'poster' | 'resource' | 'speaker' | 'slides' | 'thanks',
    id: match[2] ?? '',
  };
}
