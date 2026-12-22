'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';

import { ProgressBar } from '@/components/ProgressBar';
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
    const started = Date.now();
    const toRead = status.photos - status.read;
    let done = 0;
    let faces = 0;
    try {
      for (;;) {
        if (stop.current) break;
        setMessage(done ? timeLeft(started, done, toRead) : 'Starting…');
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

  const left = Math.max(0, status.photos - status.read);
  const percent = status.photos ? (status.read / status.photos) * 100 : 0;
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <span className="text-xl font-bold tabular-nums text-ink">
            {status.read} of {status.photos} photos read
          </span>
          <span className="text-sm tabular-nums text-ink-soft">{status.faces} faces found</span>
        </p>
        <ProgressBar label="Photos read for faces" percent={percent} />
        <p aria-live="polite" className="min-h-5 text-sm text-ink-soft">
          {message ||
            (left === 0
              ? 'Every photo is read. New photos are read by themselves.'
              : 'The rest are read by themselves as people open the photo wall, or read them now.')}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {running ? (
          <button
            type="button"
            className={buttonClass('secondary')}
            onClick={() => {
              stop.current = true;
              setMessage('Stopping after this batch…');
            }}
          >
            Stop
          </button>
        ) : left > 0 ? (
          <button type="button" className={buttonClass('primary')} onClick={() => void run()}>
            {left === 1 ? 'Read the last photo now' : `Read the ${left} photos left now`}
          </button>
        ) : null}
        <Link href="/photos/find" prefetch={false} className={buttonClass('secondary')}>
          Try the search
        </Link>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="max-w-md text-sm text-ink-soft">
          Finished with face search? Delete the face data. The photos stay.
        </p>
        <button
          type="button"
          className={buttonClass('danger', 'sm')}
          disabled={running || status.read === 0}
          onClick={() => void wipe()}
        >
          Delete all face data
        </button>
      </div>
    </div>
  );
}

/** "About 3 minutes left", from the pace so far. */
function timeLeft(started: number, done: number, toRead: number): string {
  const seconds = ((Date.now() - started) / 1000 / done) * Math.max(0, toRead - done);
  if (seconds < 60) return 'Reading… less than a minute left. Keep this page open.';
  const minutes = Math.round(seconds / 60);
  return `Reading… about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} left. Keep this page open.`;
}
