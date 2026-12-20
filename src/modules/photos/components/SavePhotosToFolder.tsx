'use client';

import { useRef, useState } from 'react';

import { buttonClass } from '@/components/ui/classes';

export type FolderPhoto = { id: string; name: string; caption: string; sent: string };

/** The bits of the folder API (Chrome and Edge on a laptop) this uses. */
type FileHandle = {
  getFile(): Promise<File>;
  createWritable(): Promise<WritableStream<Uint8Array>>;
};
type FolderHandle = {
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandle>;
};
type FolderPicker = (options: {
  mode: 'readwrite';
  id?: string;
  startIn?: string;
}) => Promise<FolderHandle>;

/** Photos fetched at the same time: quick, without crowding the server. */
const AT_ONCE = 4;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** True when the folder already holds this photo, from an earlier run. */
async function alreadySaved(folder: FolderHandle, name: string): Promise<boolean> {
  try {
    const file = await (await folder.getFileHandle(name)).getFile();
    return file.size > 0;
  } catch {
    return false;
  }
}

async function savePhoto(folder: FolderHandle, photo: FolderPhoto): Promise<void> {
  let last: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(`/api/photos/${encodeURIComponent(photo.id)}`);
      if (!response.ok || !response.body) throw new Error(`server answered ${response.status}`);
      const handle = await folder.getFileHandle(photo.name, { create: true });
      await response.body.pipeTo(await handle.createWritable());
      return;
    } catch (error) {
      last = error;
      await wait(1500 * (attempt + 1));
    }
  }
  throw last;
}

function captionsCsv(photos: FolderPhoto[]): string {
  const cell = (text: string) => {
    // A leading = + - or @ would run as a formula when the file opens in Excel.
    const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return ['file,caption,sent', ...photos.map((p) => `${p.name},${cell(p.caption)},${p.sent}`)].join(
    '\n',
  );
}

/**
 * Saves every approved photo as its own JPEG straight into a folder the
 * person picks (Chrome or Edge on a laptop). No zip to wait for: the count
 * goes up photo by photo. Pressing again later skips the photos already in
 * the folder, so a dropped connection only means pressing once more.
 */
export function SavePhotosToFolder({ photos }: { photos: FolderPhoto[] }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [failed, setFailed] = useState(0);
  const stop = useRef(false);

  async function run() {
    const picker = (window as unknown as { showDirectoryPicker?: FolderPicker })
      .showDirectoryPicker;
    setProblem(null);
    if (!picker) {
      setProblem(
        'This browser cannot save into a folder. Use Chrome or Edge on a laptop, or the zip parts below.',
      );
      return;
    }
    let folder: FolderHandle;
    try {
      setStatus('Choose a folder in the window that opened…');
      folder = await picker({ mode: 'readwrite', id: 'event-photos', startIn: 'downloads' });
    } catch {
      setStatus(null);
      setProblem(
        'No folder was chosen. If Chrome said the folder "contains system files", press the button again, use New folder in that window (for example "Summit photos"), and choose the new folder.',
      );
      return;
    }

    stop.current = false;
    setBusy(true);
    setDone(0);
    setFailed(0);
    let saved = 0;
    let skipped = 0;
    let missed = 0;
    let next = 0;
    const show = () => {
      setDone(saved + skipped + missed);
      setStatus(
        `Saved ${saved + skipped} of ${photos.length}` +
          (skipped ? ` (${skipped} were already in the folder)` : '') +
          (missed ? `. ${missed} could not be saved` : ''),
      );
    };
    show();

    async function worker() {
      while (!stop.current && next < photos.length) {
        const photo = photos[next++] as FolderPhoto;
        try {
          if (await alreadySaved(folder, photo.name)) skipped++;
          else {
            await savePhoto(folder, photo);
            saved++;
          }
        } catch {
          missed++;
        }
        show();
      }
    }
    await Promise.all(Array.from({ length: AT_ONCE }, worker));

    try {
      const list = await folder.getFileHandle('captions.csv', { create: true });
      const writable = await list.createWritable();
      const writer = writable.getWriter();
      await writer.write(new TextEncoder().encode(captionsCsv(photos)));
      await writer.close();
    } catch {
      // The photos matter; the caption list is a bonus.
    }

    setFailed(missed);
    setBusy(false);
    if (stop.current) {
      setStatus(
        `Stopped after ${saved + skipped} of ${photos.length}. Press the button again to carry on.`,
      );
    } else if (missed === 0) {
      setStatus(
        `Done: all ${photos.length} photos are in the folder, with captions.csv listing each one.`,
      );
    } else {
      setStatus(
        `${saved + skipped} of ${photos.length} saved. Press the button again and choose the same folder to fetch the ${missed} missing.`,
      );
    }
  }

  const percent = photos.length ? Math.round((done / photos.length) * 100) : 0;

  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void run()}
          disabled={busy}
          className={buttonClass('primary', 'md')}
        >
          {busy
            ? 'Saving…'
            : failed > 0
              ? 'Fetch the missing photos'
              : `Save all ${photos.length} photos to a folder`}
        </button>
        {busy ? (
          <button
            type="button"
            onClick={() => {
              stop.current = true;
            }}
            className={buttonClass('secondary', 'md')}
          >
            Stop
          </button>
        ) : null}
      </div>
      <p className="mt-1 text-xs text-ink-soft">
        Chrome or Edge on a laptop. Each photo is saved as its own file (photo-001.jpg and so on),
        the same names as in the Excel report. Make a new folder when asked: Chrome will not save
        into Downloads or Desktop themselves. If it stops, press again and choose the same folder:
        photos already there are skipped.
      </p>
      {busy || done > 0 ? (
        <div
          className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label="Photos saved"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 min-h-5 text-sm text-ink-soft">
        {status}
      </p>
      {problem ? (
        <p
          role="alert"
          className="mt-1 rounded-xl border border-warning bg-warning/10 p-3 text-sm text-ink"
        >
          {problem}
        </p>
      ) : null}
    </div>
  );
}
