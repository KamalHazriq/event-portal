/**
 * Saving a set of photos from the browser. Pure parts, see
 * save-photos.test.ts.
 */
import { crc32 } from '@/lib/crc32';

/** Photos handed to the share sheet at once: phones refuse or struggle with more. */
export const SHARE_AT_ONCE = 10;

export function inBatches<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export type SaveWay = 'share' | 'files' | 'zip';

/**
 * How this device saves many photos best. iPhones and iPads: the share sheet
 * (Save Images), since the installed app cannot download. Android: each
 * photo as a download, which lands in the gallery. Laptops: one zip file.
 */
export function saveWay(userAgent: string, touchPoints: number): SaveWay {
  if (/iPhone|iPad|iPod/.test(userAgent)) return 'share';
  // An iPad says it is a Mac; a real Mac has no touch screen.
  if (/Macintosh/.test(userAgent) && touchPoints > 1) return 'share';
  return /Android/.test(userAgent) ? 'files' : 'zip';
}

/** One zip of files kept as they are: JPEGs do not get smaller. */
export function zipFiles(files: { name: string; data: Uint8Array<ArrayBuffer> }[]): Blob {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  const DATE = ((2026 - 1980) << 9) | (12 << 5) | 16;
  for (const { name, data } of files) {
    const label = new Uint8Array(new TextEncoder().encode(name));
    const crc = crc32(data);
    /** The fields both headers share, from "version needed" to "extra length". */
    const shared = (view: DataView, at: number) => {
      view.setUint16(at, 20, true);
      view.setUint16(at + 2, 0x0800, true); // UTF-8 names
      view.setUint16(at + 8, DATE, true);
      view.setUint32(at + 10, crc, true);
      view.setUint32(at + 14, data.length, true);
      view.setUint32(at + 18, data.length, true);
      view.setUint16(at + 22, label.length, true);
    };
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true);
    shared(head, 4);
    const record = new DataView(new ArrayBuffer(46));
    record.setUint32(0, 0x02014b50, true);
    record.setUint16(4, 20, true);
    shared(record, 6);
    record.setUint32(42, offset, true);
    parts.push(new Uint8Array(head.buffer), label, data);
    central.push(new Uint8Array(record.buffer), label);
    offset += 30 + label.length + data.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(
    12,
    central.reduce((sum, p) => sum + p.length, 0),
    true,
  );
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}
