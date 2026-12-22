'use client';

import { useEffect, useRef, useState } from 'react';

import { ProgressBar } from '@/components/ProgressBar';
import { buttonClass } from '@/components/ui/classes';

import { inBatches, saveWay, SHARE_AT_ONCE, zipFiles } from '../save-photos';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** One photo, tried three times: hotel Wi-Fi drops now and then. */
async function getPhoto(id: string): Promise<Blob> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(`/api/photos/${encodeURIComponent(id)}`);
      if (!response.ok) throw new Error(`server answered ${response.status}`);
      return await response.blob();
    } catch (error) {
      if (attempt === 3) throw error;
      await wait(1000 * attempt);
    }
  }
}

function download(blob: Blob, name: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

type State =
  | { step: 'idle' }
  | { step: 'getting'; done: number; of: number }
  /** iPhone: a set is ready, and a tap opens the share sheet for it. */
  | { step: 'ready'; files: File[]; batch: number; batches: number }
  | { step: 'finished'; text: string; missed: number };

/**
 * "Save all": every photo of this person, in the way that works on their
 * device (see saveWay). On an iPhone the photos come in sets of ten, each
 * opened with a tap: Safari only shows the share sheet straight after one.
 */
export function SaveMyPhotos({ ids }: { ids: string[] }) {
  const [state, setState] = useState<State>({ step: 'idle' });
  const missed = useRef(0);
  /** The photos of the save that is going: adding one meanwhile must not mix up the sets. */
  const saving = useRef(ids);
  // A new search, or leaving the page, stops a save that is still going.
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);

  const nameOf = (id: string) =>
    `power-summit-${String(saving.current.indexOf(id) + 1).padStart(3, '0')}-${id.slice(-6)}.jpg`;

  /** Fetches photos one by one, moving the bar; a photo that fails is skipped. */
  async function get(list: string[], each: (blob: Blob, name: string) => unknown) {
    for (const [i, id] of list.entries()) {
      if (gone.current) return;
      setState({ step: 'getting', done: i, of: list.length });
      try {
        await each(await getPhoto(id), nameOf(id));
      } catch {
        missed.current++;
      }
    }
  }

  function finish(text: string) {
    if (!gone.current) setState({ step: 'finished', text, missed: missed.current });
  }

  async function getSet(batch: number) {
    const batches = inBatches(saving.current, SHARE_AT_ONCE);
    const list = batches[batch];
    if (!list) return finish('Done. Your photos are in the Photos app.');
    const files: File[] = [];
    await get(list, (blob, name) => files.push(new File([blob], name, { type: 'image/jpeg' })));
    if (gone.current) return;
    if (!files.length) return getSet(batch + 1);
    setState({ step: 'ready', files, batch, batches: batches.length });
  }

  async function start() {
    missed.current = 0;
    saving.current = ids;
    let way = saveWay(navigator.userAgent, navigator.maxTouchPoints);
    const sample = new File([''], 'a.jpg', { type: 'image/jpeg' });
    if (way === 'share' && !navigator.canShare?.({ files: [sample] })) way = 'zip';
    if (way === 'share') return getSet(0);
    if (way === 'files') {
      await get(saving.current, async (blob, name) => {
        download(blob, name);
        // Chrome drops downloads started too close together.
        await wait(400);
      });
      return finish(
        'Done. Look in your gallery or Downloads. If Chrome asks to download multiple files, choose Allow.',
      );
    }
    const files: { name: string; data: Uint8Array<ArrayBuffer> }[] = [];
    await get(saving.current, async (blob, name) => {
      files.push({ name, data: new Uint8Array(await blob.arrayBuffer()) });
    });
    if (gone.current) return;
    if (files.length) download(zipFiles(files), 'my-power-summit-photos.zip');
    finish(files.length ? 'Done. The zip file is in your Downloads.' : 'Nothing could be saved.');
  }

  async function share(files: File[], batch: number) {
    try {
      await navigator.share({ files });
    } catch {
      return; // Closed without saving: the button stays, to try again.
    }
    void getSet(batch + 1);
  }

  return (
    <div className="space-y-2">
      {state.step === 'ready' ? (
        <>
          <button
            type="button"
            className={buttonClass('primary')}
            onClick={() => void share(state.files, state.batch)}
          >
            {state.batches === 1
              ? `Save ${state.files.length === 1 ? 'the photo' : `the ${state.files.length} photos`} now`
              : `Save set ${state.batch + 1} of ${state.batches} (${state.files.length} photos)`}
          </button>
          <p className="text-sm text-ink-soft">Then choose Save Images.</p>
        </>
      ) : (
        <button
          type="button"
          className={buttonClass('primary')}
          disabled={state.step === 'getting'}
          onClick={() => void start()}
        >
          {state.step === 'getting'
            ? 'Getting your photos…'
            : ids.length === 1
              ? 'Save this photo'
              : `Save all ${ids.length} photos`}
        </button>
      )}
      {state.step === 'getting' ? (
        <>
          <ProgressBar label="Photos fetched" percent={(state.done / state.of) * 100} />
          <p className="text-sm text-ink-soft">
            Photo {state.done + 1} of {state.of}. Keep this page open.
          </p>
        </>
      ) : null}
      <p role="status" className="text-sm text-ink">
        {state.step === 'finished'
          ? `${state.text}${state.missed ? ` ${state.missed} could not be saved; try again for those.` : ''}`
          : ''}
      </p>
    </div>
  );
}
