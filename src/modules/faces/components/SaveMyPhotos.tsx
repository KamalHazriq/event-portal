'use client';

import { useEffect, useRef, useState } from 'react';

import { ProgressBar } from '@/components/ProgressBar';
import { buttonClass } from '@/components/ui/classes';

import { saveWay, SHARE_AT_ONCE, SHARE_FEWER, zipFiles, type SaveWay } from '../save-photos';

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

/** How to save here; an iPhone browser that cannot share files gets a zip. */
function wayHere(): SaveWay {
  const way = saveWay(navigator.userAgent, navigator.maxTouchPoints);
  const sample = new File([''], 'a.jpg', { type: 'image/jpeg' });
  return way === 'share' && !navigator.canShare?.({ files: [sample] }) ? 'zip' : way;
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

/** Photos `from` up to `to` (not included) of `total`, ready to share. */
type ShareSet = { files: File[]; from: number; to: number; total: number };

type State =
  | { step: 'idle' }
  | { step: 'getting'; done: number; of: number }
  /** iPhone: photos are ready, and a tap opens the share sheet for them. */
  | { step: 'ready'; set: ShareSet }
  | { step: 'finished'; text: string; missed: number };

/**
 * "Save all": every photo of this person, in the way that works on their
 * device (see saveWay). An iPhone only lets a website open the share sheet,
 * and only straight after a tap. So the first photos are fetched as soon as
 * the results show: Save all then opens the sheet at once.
 */
export function SaveMyPhotos({ ids }: { ids: string[] }) {
  const [state, setState] = useState<State>({ step: 'idle' });
  const missed = useRef(0);
  /** The photos of the save that is going: adding one meanwhile must not mix up the sets. */
  const saving = useRef(ids);
  /** iPhone: photos fetched and not shared yet; null could not be fetched. */
  const fetched = useRef(new Map<string, Blob | null>());
  const fetching = useRef(new Map<string, Promise<void>>());
  const perSet = useRef(SHARE_AT_ONCE);
  const started = useRef(false);
  /** The share sheet is open: a second tap must not open another. */
  const sharing = useRef(false);
  // A new search, or leaving the page, stops a save that is still going.
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);

  /** Fetches one photo to keep for the share sheet, once however often it is asked. */
  function keep(id: string): Promise<void> {
    if (fetched.current.has(id)) return Promise.resolve();
    const going = fetching.current.get(id);
    if (going) return going;
    const job = getPhoto(id)
      .catch(() => null)
      .then((blob) => {
        fetching.current.delete(id);
        fetched.current.set(id, blob);
      });
    fetching.current.set(id, job);
    return job;
  }

  /** Fetches these photos, a few at a time. */
  async function keepAll(list: string[], after: () => void = () => undefined) {
    const rest = [...list];
    const worker = async () => {
      for (let id = rest.shift(); id && !gone.current; id = rest.shift()) {
        await keep(id);
        after();
      }
    };
    await Promise.all(Array.from({ length: 3 }, worker));
  }

  const first = ids.slice(0, SHARE_AT_ONCE).join(' ');
  useEffect(() => {
    if (!started.current && wayHere() === 'share') void keepAll(first.split(' '));
    // keepAll only uses refs, so the first copy of it stays right.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first]);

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

  /** The next photos to share, from what was fetched. */
  function setFrom(from: number): ShareSet {
    const to = Math.min(from + perSet.current, saving.current.length);
    const files = saving.current.slice(from, to).flatMap((id) => {
      const blob = fetched.current.get(id);
      return blob ? [new File([blob], nameOf(id), { type: 'image/jpeg' })] : [];
    });
    return { files, from, to, total: saving.current.length };
  }

  async function getSet(from: number): Promise<void> {
    const list = saving.current.slice(from, from + perSet.current);
    if (!list.length) {
      return finish(
        missed.current === saving.current.length
          ? 'Nothing could be saved.'
          : 'Done. Your photos are in the Photos app.',
      );
    }
    const show = () => {
      const done = list.filter((id) => fetched.current.has(id)).length;
      if (!gone.current) setState({ step: 'getting', done, of: list.length });
    };
    show();
    await keepAll(list, show);
    if (gone.current) return;
    const set = setFrom(from);
    if (!set.files.length) return next(set);
    setState({ step: 'ready', set });
  }

  /** Lets go of the photos just shared and gets the following ones. */
  function next(set: ShareSet): Promise<void> {
    missed.current += set.to - set.from - set.files.length;
    for (const id of saving.current.slice(set.from, set.to)) fetched.current.delete(id);
    return getSet(set.to);
  }

  async function share(set: ShareSet) {
    if (sharing.current) return;
    sharing.current = true;
    try {
      await navigator.share({ files: set.files });
    } catch (error) {
      sharing.current = false;
      if (gone.current) return;
      const name = error instanceof Error ? error.name : '';
      // Closed without saving, or the tap was too long ago: tap again.
      if (name === 'AbortError' || name === 'NotAllowedError') {
        return setState({ step: 'ready', set });
      }
      // Too much for this phone at once: go on with fewer photos.
      if (perSet.current > SHARE_FEWER) {
        perSet.current = SHARE_FEWER;
        return getSet(set.from);
      }
      return finish('This phone could not save them together. Open a photo to save it by itself.');
    }
    sharing.current = false;
    await next(set);
  }

  async function start() {
    missed.current = 0;
    saving.current = ids;
    started.current = true;
    const way = wayHere();
    if (way === 'share') {
      // Photos that failed before get another try.
      for (const [id, blob] of fetched.current) if (!blob) fetched.current.delete(id);
      const list = saving.current.slice(0, perSet.current);
      // All here already: open the share sheet in this very tap.
      if (list.every((id) => fetched.current.has(id))) return share(setFrom(0));
      return getSet(0);
    }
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

  return (
    <div className="space-y-2">
      {state.step === 'ready' ? (
        <>
          <button
            type="button"
            className={buttonClass('primary')}
            onClick={() => void share(state.set)}
          >
            {state.set.from === 0 && state.set.to === state.set.total
              ? `Save ${state.set.files.length === 1 ? 'the photo' : `the ${state.set.files.length} photos`} now`
              : `Save photos ${state.set.from + 1} to ${state.set.to} of ${state.set.total}`}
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
            Photo {Math.min(state.done + 1, state.of)} of {state.of}. Keep this page open.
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
