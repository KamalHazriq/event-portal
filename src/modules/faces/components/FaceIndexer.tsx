'use client';

import { useRef, useState } from 'react';

import { buttonClass } from '@/components/ui/classes';

type Status = { photos: number; read: number; faces: number; todo: string[] };

/**
 * Reads the faces in every wall photo not read yet, on the server, a batch
 * at a time. New photos are read by themselves too; this is for catching
 * up at once. Safe to stop and start again.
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
    let done = 0;
    let faces = 0;
    try {
      for (;;) {
        if (stop.current) break;
        setMessage(done ? `Read ${done} photos so far…` : 'Reading photos on the server…');
        const response = await fetch('/api/faces/read', { method: 'POST' });
        if (!response.ok) throw new Error(`read failed: ${response.status}`);
        const result = (await response.json()) as { read: number; faces: number; left: number };
        done += result.read;
        faces += result.faces;
        setStatus((s) => ({ ...s, read: s.read + result.read, faces: s.faces + result.faces }));
        if (result.left <= 0 || result.read === 0) break;
      }
      setMessage(
        stop.current
          ? `Stopped after ${done} photos. They keep being read by themselves.`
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
            {left === 0 ? 'Every photo is read' : `Read the ${left} photos left now`}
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
