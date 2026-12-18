'use client';

import { useState } from 'react';

import { buttonClass } from '@/components/ui/classes';

type Part = { href: string; name: string };

/** The bits of the folder API (Chrome and Edge on a laptop) this uses. */
type Writable = WritableStream<Uint8Array>;
type FolderHandle = {
  getFileHandle(
    name: string,
    options: { create: boolean },
  ): Promise<{ createWritable(): Promise<Writable> }>;
};
type FolderPicker = (options: {
  mode: 'readwrite';
  id?: string;
  startIn?: string;
}) => Promise<FolderHandle>;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function open(href: string): Promise<Response> {
  const response = await fetch(href, { cache: 'no-store' });
  if (response.status === 401 || response.status === 403) {
    throw new Error('signed out: sign in again and retry');
  }
  if (!response.ok || !response.body) throw new Error(`server answered ${response.status}`);
  return response;
}

/** Tries a part three times, with a pause between tries. */
async function withRetries(job: () => Promise<void>): Promise<void> {
  let last: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await job();
      return;
    } catch (error) {
      last = error;
      if (error instanceof Error && error.message.startsWith('signed out')) break;
      await wait(2000 * (attempt + 1));
    }
  }
  throw last;
}

/**
 * One tap downloads every part of the photo zip, one after the other.
 *
 * On Chrome or Edge on a laptop, the person picks a folder once and each zip
 * is written straight into it as it arrives. The browser cannot block that
 * as "too many downloads", and nothing large is held in memory. Elsewhere,
 * each part is fetched in full and then saved as a normal download.
 *
 * A part that fails is tried again, then skipped; the list shows which parts
 * are missing and why, with a button to fetch only those.
 */
export function DownloadAllParts({ parts }: { parts: Part[] }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ part: Part; reason: string }[]>([]);
  const [noFolder, setNoFolder] = useState(false);

  async function saveToFolder(folder: FolderHandle, part: Part) {
    await withRetries(async () => {
      const response = await open(part.href);
      const file = await folder.getFileHandle(part.name, { create: true });
      const writable = await file.createWritable();
      await response.body!.pipeTo(writable);
    });
  }

  async function saveAsDownload(part: Part) {
    let blob: Blob | null = null;
    await withRetries(async () => {
      blob = await (await open(part.href)).blob();
    });
    const url = URL.createObjectURL(blob!);
    const a = document.createElement('a');
    a.href = url;
    a.download = part.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Freed later, so the browser has time to finish saving it.
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
    await wait(2000);
  }

  async function run(list: Part[], useFolder = true) {
    const picker = (window as unknown as { showDirectoryPicker?: FolderPicker })
      .showDirectoryPicker;
    let folder: FolderHandle | null = null;
    if (picker && useFolder) {
      setNoFolder(false);
      setStatus('Choose a folder for the photos in the window that opened…');
      try {
        folder = await picker({ mode: 'readwrite', id: 'event-photos', startIn: 'downloads' });
      } catch (error) {
        // No folder: the window was closed, or Chrome refused the folder
        // (it will not use Downloads, Desktop or Documents themselves).
        // Say so, and offer normal downloads instead of doing nothing.
        if (error instanceof DOMException && error.name === 'AbortError') {
          setStatus(null);
          setNoFolder(true);
          return;
        }
        folder = null;
      }
    }
    setNoFolder(false);
    setBusy(true);
    setFailed([]);
    const missed: { part: Part; reason: string }[] = [];
    for (const [i, part] of list.entries()) {
      setStatus(`Saving ${part.name} (${i + 1} of ${list.length})…`);
      try {
        if (folder) await saveToFolder(folder, part);
        else await saveAsDownload(part);
      } catch (error) {
        missed.push({
          part,
          reason: error instanceof Error ? error.message : 'the connection dropped',
        });
      }
    }
    setFailed(missed);
    const saved = list.length - missed.length;
    setStatus(
      missed.length === 0
        ? folder
          ? `Done: all ${list.length} parts are in the folder you chose.`
          : `Done: ${list.length} parts sent to Downloads. If some are missing, Chrome may have asked to "download multiple files": choose Allow, then press the button again.`
        : `${saved} of ${list.length} saved.`,
    );
    setBusy(false);
  }

  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void run(parts)}
          disabled={busy}
          className={buttonClass('primary', 'md')}
        >
          {busy ? 'Saving…' : `Download all ${parts.length} parts`}
        </button>
        {failed.length > 0 && !busy ? (
          <button
            type="button"
            onClick={() => void run(failed.map((f) => f.part))}
            className={buttonClass('secondary', 'md')}
          >
            Try the {failed.length} missing again
          </button>
        ) : null}
      </div>
      <p className="mt-1 text-xs text-ink-soft">
        On Chrome or Edge you choose a folder once, and every part is saved into it. Make a new
        folder first (for example &quot;Summit photos&quot; inside Downloads): Chrome will not save
        into Downloads, Desktop or Documents themselves.
      </p>
      {noFolder && !busy ? (
        <div role="alert" className="mt-2 rounded-xl border border-warning bg-warning/10 p-3">
          <p className="text-sm text-ink">
            No folder was chosen, so nothing was saved. If Chrome said the folder &quot;contains
            system files&quot;, press the button again and use <strong>New folder</strong> in that
            window, then choose the new folder.
          </p>
          <button
            type="button"
            onClick={() => void run(parts, false)}
            className={buttonClass('secondary', 'sm', 'mt-2')}
          >
            Save as normal downloads instead
          </button>
        </div>
      ) : null}
      <p role="status" aria-live="polite" className="mt-1 min-h-5 text-sm text-ink-soft">
        {status}
      </p>
      {failed.length > 0 ? (
        <ul className="mt-1 list-disc pl-5 text-sm text-ink">
          {failed.map((f) => (
            <li key={f.part.name}>
              {f.part.name}: {f.reason}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
