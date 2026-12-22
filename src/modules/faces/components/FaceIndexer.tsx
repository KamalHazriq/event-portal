'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';

import { ProgressBar } from '@/components/ProgressBar';
import { buttonClass } from '@/components/ui/classes';

import { readLines, timeLeft } from '../lines';

type Status = { photos: number; read: number; faces: number; todo: string[] };
type Line = {
  step?: string;
  ok?: boolean;
  read?: number;
  faces?: number;
  left?: number;
  failed?: number;
};

/** Goes on this many times after a problem before asking for help. */
const TRIES = 3;
class NotReady extends Error {}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Reads the faces in every wall photo not read yet, on the server, a batch
 * at a time, with the bar moving after each photo. New photos are read by
 * themselves too; this is for catching up at once. Safe to stop and start
 * again: every photo read is kept.
 */
export function FaceIndexer({ initial }: { initial: Status }) {
  const [status, setStatus] = useState(initial);
  const [message, setMessage] = useState('');
  const [running, setRunning] = useState(false);
  const stop = useRef<AbortController | null>(null);

  async function refresh(): Promise<Status> {
    const response = await fetch('/api/faces/index');
    if (!response.ok) throw new Error(`status failed: ${response.status}`);
    const next = (await response.json()) as Status;
    setStatus(next);
    return next;
  }

  async function run() {
    const stopper = new AbortController();
    stop.current = stopper;
    setRunning(true);
    setMessage('Getting the face reader ready…');
    let base = status;
    let done = 0;
    /** Time spent on photos, without starting the reader. */
    let busyMs = 0;
    let problems = 0;
    try {
      for (;;) {
        let last = 0;
        let mark = Date.now();
        let result: Line;
        try {
          const response = await fetch('/api/faces/read?watch=1', {
            method: 'POST',
            signal: stopper.signal,
          });
          if (response.status === 503) throw new NotReady();
          if (!response.ok) throw new Error(`read failed: ${response.status}`);
          const from = base;
          result = await readLines<Line>(response, (line) => {
            if (line.step !== 'photo') return;
            const read = line.read ?? 0;
            // The first photo of a batch may include starting the reader.
            if (read > 1 && read > last) {
              busyMs += Date.now() - mark;
              done += read - last;
            }
            last = read;
            mark = Date.now();
            problems = 0;
            const now = Math.min(from.photos, from.read + read);
            setStatus({ ...from, read: now, faces: from.faces + (line.faces ?? 0) });
            const time = timeLeft(busyMs, done, from.photos - now);
            if (now < from.photos) {
              setMessage(
                `Reading photo ${now + 1} of ${from.photos}${time ? ` · ${time}` : ''}. Keep this page open.`,
              );
            }
          });
          if (!result.ok) throw new Error('read failed');
        } catch (error) {
          if (stopper.signal.aborted || error instanceof NotReady) throw error;
          if (++problems > TRIES) throw error;
          setMessage(`A problem came up. Trying again (${problems} of ${TRIES})…`);
          await wait(problems * 2000);
          if (stopper.signal.aborted) throw error;
          base = await refresh().catch(() => base);
          continue;
        }
        base = await refresh().catch(() => ({
          ...base,
          read: base.read + (result.read ?? 0),
          faces: base.faces + (result.faces ?? 0),
        }));
        const left = base.photos - base.read;
        if (left <= 0) {
          setMessage(`Done: all ${base.photos} photos read, ${base.faces} faces found.`);
          break;
        }
        if (!result.read) {
          setMessage(
            `Finished, but ${left} ${left === 1 ? 'photo' : 'photos'} could not be read. Press the button to try again.`,
          );
          break;
        }
      }
    } catch (error) {
      await refresh().catch(() => undefined);
      setMessage(
        stopper.signal.aborted
          ? 'Stopped. Press the button to carry on from here.'
          : error instanceof NotReady
            ? 'The face reader is not on the server. It is downloaded when the portal is deployed, so ask for a new deploy.'
            : 'It stopped after 3 tries. Check your internet, then press the button to carry on from here.',
      );
    } finally {
      setRunning(false);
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
          <span className="text-4xl font-bold tabular-nums text-ink">
            {/* 100% only when every photo is read. */}
            {left > 0 ? Math.min(99, Math.floor(percent)) : 100}%
          </span>
          <span className="text-sm tabular-nums text-ink-soft">
            {status.read} of {status.photos} photos read · {status.faces} faces found
          </span>
        </p>
        <ProgressBar label="Photos read for faces" percent={percent} busy={running} />
        {/* Read out when it starts or stops, not after every photo. */}
        <p aria-live={running ? 'off' : 'polite'} className="min-h-5 text-sm text-ink-soft">
          {message ||
            (left === 0
              ? 'Every photo is read. New photos are read by themselves.'
              : 'New photos are read by themselves. Read the rest now.')}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {running ? (
          <button
            type="button"
            className={buttonClass('secondary')}
            onClick={() => stop.current?.abort()}
          >
            Stop
          </button>
        ) : left > 0 ? (
          <button type="button" className={buttonClass('primary')} onClick={() => void run()}>
            {left === 1 ? 'Read the last photo now' : `Read the ${left} photos left now`}
          </button>
        ) : null}
        <Link href="/photos/find" prefetch={false} className={buttonClass('secondary')}>
          Find photos of me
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
