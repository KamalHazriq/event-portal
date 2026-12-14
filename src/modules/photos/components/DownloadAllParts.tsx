'use client';

import { useState } from 'react';

import { buttonClass } from '@/components/ui/classes';

type Part = { href: string; name: string };

/**
 * One tap downloads every part of the photo zip, one after the other. Each
 * part is fetched in full before it is saved, so a part cut off on the way
 * is tried again instead of saved broken. A part that still fails is skipped,
 * not the end of the run: the missing ones can be fetched again with one tap.
 * The browser may ask once to allow several downloads.
 */
export function DownloadAllParts({ parts }: { parts: Part[] }) {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState<Part[]>([]);

  async function fetchPart(href: string): Promise<Blob> {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetch(href, { cache: 'no-store' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.blob();
      } catch (error) {
        lastError = error;
        await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
      }
    }
    throw lastError;
  }

  async function run(list: Part[]) {
    setBusy(true);
    const failed: Part[] = [];
    for (const [i, part] of list.entries()) {
      setStatus(`Downloading ${part.name} (${i + 1} of ${list.length})…`);
      try {
        const blob = await fetchPart(part.href);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = part.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        // Keep the file in memory long enough for the browser to finish
        // saving it; freeing it too soon can stop a big zip being saved.
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
        // A pause between saves, so the browser does not drop any.
        await new Promise((resolve) => setTimeout(resolve, 1500));
      } catch {
        failed.push(part);
      }
    }
    setMissing(failed);
    setStatus(
      failed.length === 0
        ? `Done: ${list.length} parts sent to your Downloads folder. If any are missing there, allow "multiple downloads" for this site and tap again.`
        : `${list.length - failed.length} of ${list.length} saved. Not saved: ${failed
            .map((p) => p.name)
            .join(', ')}.`,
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
          {busy ? 'Downloading…' : `Download all ${parts.length} parts`}
        </button>
        {missing.length > 0 && !busy ? (
          <button
            type="button"
            onClick={() => void run(missing)}
            className={buttonClass('secondary', 'md')}
          >
            Download the {missing.length} missing
          </button>
        ) : null}
      </div>
      <p role="status" aria-live="polite" className="mt-1 min-h-5 text-sm text-ink-soft">
        {status}
      </p>
    </div>
  );
}
