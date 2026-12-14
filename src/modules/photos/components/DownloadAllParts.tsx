'use client';

import { useState } from 'react';

import { buttonClass } from '@/components/ui/classes';

/**
 * One tap downloads every part of the photo zip, one after the other. Each
 * part is fetched in full before it is saved, so a part cut off on the way
 * is tried again instead of saved broken. The browser may ask once to allow
 * several downloads.
 */
export function DownloadAllParts({ parts }: { parts: { href: string; name: string }[] }) {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function fetchPart(href: string): Promise<Blob> {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetch(href, { cache: 'no-store' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.blob();
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError;
  }

  async function run() {
    setBusy(true);
    try {
      for (const [i, part] of parts.entries()) {
        setStatus(`Downloading part ${i + 1} of ${parts.length}…`);
        const blob = await fetchPart(part.href);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = part.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        // Give the browser a moment to start saving before the next one.
        await new Promise((resolve) => setTimeout(resolve, 800));
        URL.revokeObjectURL(url);
      }
      setStatus(`Done: ${parts.length} parts saved to your Downloads folder.`);
    } catch {
      setStatus('A part did not come through. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => void run()}
        disabled={busy}
        className={buttonClass('primary', 'md')}
      >
        {busy ? 'Downloading…' : `Download all ${parts.length} parts`}
      </button>
      <p role="status" aria-live="polite" className="mt-1 min-h-5 text-sm text-ink-soft">
        {status}
      </p>
    </div>
  );
}
