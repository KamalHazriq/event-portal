'use client';

import { useRef, useState } from 'react';

import { buttonClass } from '@/components/ui/classes';

import { findFaces, loadFaceModel, pictureFrom } from '../model';

type Status = { photos: number; read: number; faces: number; todo: string[] };

/**
 * Reads the faces in every wall photo not read yet. The face model runs in
 * this browser (a laptop is quickest); each photo's face numbers are sent to
 * the portal one at a time. Safe to stop and start again.
 */
export function FaceIndexer({ initial }: { initial: Status }) {
  const [status, setStatus] = useState(initial);
  const [message, setMessage] = useState('');
  const [running, setRunning] = useState(false);
  const stop = useRef(false);

  async function refresh(): Promise<Status> {
    const next = (await (await fetch('/api/faces/index')).json()) as Status;
    setStatus(next);
    return next;
  }

  async function run() {
    setRunning(true);
    stop.current = false;
    try {
      setMessage('Getting the face reader ready (about 13 MB, once)…');
      await loadFaceModel('ssd');
      const { todo } = await refresh();
      let done = 0;
      let faces = 0;
      for (const id of todo) {
        if (stop.current) break;
        setMessage(`Reading photo ${done + 1} of ${todo.length}…`);
        const blob = await (await fetch(`/api/photos/${id}`)).blob();
        const found = await findFaces(await pictureFrom(blob, 1600), 'ssd');
        const response = await fetch('/api/faces/index', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ photoId: id, faces: found.map((f) => f.descriptor) }),
        });
        if (!response.ok) throw new Error(`save failed: ${response.status}`);
        done++;
        faces += found.length;
        setStatus((s) => ({ ...s, read: s.read + 1, faces: s.faces + found.length }));
      }
      setMessage(
        stop.current
          ? `Stopped after ${done} photos. Press the button again to carry on.`
          : `Done: ${done} photos read, ${faces} faces found.`,
      );
    } catch {
      setMessage('Something went wrong. Press the button again to carry on where it stopped.');
    } finally {
      setRunning(false);
      await refresh().catch(() => undefined);
    }
  }

  async function wipe() {
    if (!window.confirm('Delete every face kept for the photo search? Photos stay as they are.')) {
      return;
    }
    const response = await fetch('/api/faces/index', { method: 'DELETE' });
    setMessage(response.ok ? 'Every face was deleted.' : 'Could not delete. Try again.');
    await refresh().catch(() => undefined);
  }

  const left = status.photos - status.read;
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg border border-line p-3">
          <dt className="text-xs text-ink-soft">Photos on the wall</dt>
          <dd className="text-2xl font-bold text-ink">{status.photos}</dd>
        </div>
        <div className="rounded-lg border border-line p-3">
          <dt className="text-xs text-ink-soft">Read for faces</dt>
          <dd className="text-2xl font-bold text-ink">{status.read}</dd>
        </div>
        <div className="rounded-lg border border-line p-3">
          <dt className="text-xs text-ink-soft">Faces found</dt>
          <dd className="text-2xl font-bold text-ink">{status.faces}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-2">
        {running ? (
          <button
            type="button"
            className={buttonClass('secondary')}
            onClick={() => (stop.current = true)}
          >
            Stop
          </button>
        ) : (
          <button
            type="button"
            className={buttonClass('primary')}
            disabled={left === 0}
            onClick={() => void run()}
          >
            {left === 0 ? 'Every photo is read' : `Read faces in ${left} new photos`}
          </button>
        )}
        <button
          type="button"
          className={buttonClass('danger')}
          disabled={running || status.read === 0}
          onClick={() => void wipe()}
        >
          Delete all face data
        </button>
      </div>
      <p aria-live="polite" className="text-sm font-semibold text-ink">
        {message}
      </p>
    </div>
  );
}
