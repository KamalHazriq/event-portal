'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { ProgressBar } from '@/components/ProgressBar';
import { buttonClass, fileClass } from '@/components/ui/classes';

import { formatBytes, UPLOAD_LIMITS } from '../logic';
import { alreadyThere, planUploads, usesTitle, type PlanPlaces } from '../plan';

type Row = {
  key: string;
  file: File;
  pdf: boolean;
  target: string;
  title: string;
  include: boolean;
  state: 'waiting' | 'sending' | 'done' | 'failed';
  problem: string;
};

const PROBLEMS: Record<string, string> = {
  'too-big': 'Over 8 MB. Make it smaller first.',
  'wrong-type': 'Not a PDF or picture the portal can use.',
  'too-many': 'Too many uploads in a row. Wait a few minutes, then press Upload again.',
  full: 'The file list is full. Remove a file below first.',
  stored: 'Uploaded, but not put anywhere. Find it in the list below.',
};
/** The rest would fail the same way, so stop there. */
const STOP = new Set(['too-many', 'full', 'signed-out']);

const field =
  'mt-1 block min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-ink';

/** Sends one file the way the single form does, and gives back the short result code. */
async function send(row: Row): Promise<string> {
  const body = new FormData();
  body.set('for', row.target);
  if (usesTitle(row.target)) body.set('title', row.title.trim());
  body.set('file', row.file);
  const response = await fetch('/api/uploads', {
    method: 'POST',
    body,
    headers: { Accept: 'application/json' },
  });
  if (response.status === 401) return 'signed-out';
  if (response.status === 413) return 'too-big';
  if (!response.ok) return 'failed';
  return ((await response.json()) as { result?: string }).result ?? 'failed';
}

/**
 * Pick every poster and slide file in one go. Each is matched to its session
 * by name; the secretariat checks the list, then sends them one by one.
 */
export function ManyUploads({ places }: { places: PlanPlaces }) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, of: 0 });
  const [message, setMessage] = useState('');

  const picker = useRef<HTMLInputElement>(null);

  // Files picked while a slow page was still loading: show them now. React
  // was not listening yet, so tell it about the choice again.
  useEffect(() => {
    const input = picker.current;
    if (input?.files?.length) input.dispatchEvent(new Event('change', { bubbles: true }));
  }, []);

  const change = (key: string, patch: Partial<Row>) =>
    setRows((now) => now.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function choose(list: FileList | null) {
    const files = [...(list ?? [])].sort((a, b) =>
      a.name.localeCompare(b.name, 'en', { numeric: true }),
    );
    const known = files.map((file) => ({
      name: file.name,
      pdf: file.type === 'application/pdf' || /\.pdf$/i.test(file.name),
    }));
    const plan = planUploads(known, places);
    setMessage('');
    setRows(
      files.map((file, i) => {
        const row = plan[i]!;
        const big = file.size > UPLOAD_LIMITS.maxFileBytes;
        return {
          key: `${i}-${file.name}`,
          file,
          pdf: known[i]!.pdf,
          ...row,
          include: !big && row.target !== '' && !alreadyThere(row, places),
          state: 'waiting',
          problem: big ? PROBLEMS['too-big']! : '',
        };
      }),
    );
  }

  const ready = rows.filter((r) => r.include && r.target && r.state !== 'done');

  async function upload() {
    setRunning(true);
    setMessage('');
    setProgress({ done: 0, of: ready.length });
    let good = 0;
    let stopped = '';
    // One at a time: each upload changes the same saved event details.
    for (const [i, row] of ready.entries()) {
      change(row.key, { state: 'sending', problem: '' });
      let result: string;
      try {
        result = await send(row);
      } catch {
        result = 'offline';
      }
      if (result === 'ok') {
        good += 1;
        change(row.key, { state: 'done' });
      } else {
        const problem =
          result === 'offline'
            ? 'The connection dropped. Check the list below before you send it again.'
            : result === 'signed-out'
              ? 'You are signed out. Sign in again, then choose the files again.'
              : (PROBLEMS[result] ?? 'That did not work. Try this one again.');
        // An uncertain or stored one is unticked, so pressing again cannot double it.
        const sent = result === 'offline' || result === 'stored';
        change(row.key, { state: 'failed', problem, ...(sent ? { include: false } : {}) });
        if (STOP.has(result)) stopped = problem;
      }
      setProgress({ done: i + 1, of: ready.length });
      if (stopped) break;
    }
    setRunning(false);
    setMessage(
      `${good} of ${ready.length} uploaded.${
        stopped ? ` ${stopped}` : good < ready.length ? ' See the ones marked below.' : ''
      }`,
    );
    router.refresh();
  }

  return (
    <div className="space-y-4 rounded-xl border border-line bg-surface p-4 sm:p-5">
      <label className="block text-sm font-semibold text-ink">
        Files (choose many)
        <input
          ref={picker}
          type="file"
          multiple
          disabled={running}
          accept="application/pdf,image/png,image/jpeg,image/webp"
          onChange={(e) => choose(e.target.files)}
          className={fileClass('mt-1 block w-full')}
        />
      </label>

      {rows.length > 0 ? (
        <>
          <p className="text-sm text-ink-soft">
            Check where each file goes. Unticked files are left out.
          </p>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {rows.map((row) => {
              const locked = running || row.state === 'done';
              const there = row.state === 'waiting' ? alreadyThere(row, places) : '';
              const note =
                row.problem ||
                there ||
                (row.target ? '' : 'Choose where it goes, or leave it out.');
              return (
                <li key={row.key} className="space-y-2 p-3">
                  <div className="flex items-start gap-3">
                    <label className="flex min-h-11 min-w-0 flex-1 items-center gap-3 font-semibold text-ink">
                      <input
                        type="checkbox"
                        checked={row.include}
                        disabled={locked || row.file.size > UPLOAD_LIMITS.maxFileBytes}
                        onChange={(e) => change(row.key, { include: e.target.checked })}
                        className="size-5 shrink-0"
                      />
                      <span className="min-w-0 break-words">
                        {row.file.name}
                        <span className="block text-xs font-normal text-ink-soft">
                          {formatBytes(row.file.size)}
                        </span>
                      </span>
                    </label>
                    <span className="shrink-0 pt-2.5 text-sm font-semibold text-ink">
                      {row.state === 'done'
                        ? '✓ Uploaded'
                        : row.state === 'sending'
                          ? 'Uploading…'
                          : row.state === 'failed'
                            ? 'Not done'
                            : ''}
                    </span>
                  </div>
                  {row.state === 'done' ? null : (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="block min-w-0 text-sm text-ink">
                        Goes to
                        <select
                          value={row.target}
                          disabled={locked}
                          aria-label={`Where ${row.file.name} goes`}
                          onChange={(e) =>
                            change(row.key, {
                              target: e.target.value,
                              include:
                                e.target.value !== '' &&
                                row.file.size <= UPLOAD_LIMITS.maxFileBytes,
                            })
                          }
                          className={field}
                        >
                          <option value="">Choose…</option>
                          {(row.pdf
                            ? [['slides', 'Slides of a session']]
                            : [
                                ['session', 'Poster of a session'],
                                ['poster', 'One more poster (such as one per group)'],
                              ]
                          ).map(([kind, text]) => (
                            <optgroup key={kind} label={text}>
                              {places.sessions.map((s) => (
                                <option key={s.id} value={`${kind}:${s.id}`}>
                                  {kind === 'slides' ? 'Slides' : 'Poster'}: {s.day} · {s.title}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                          <optgroup label="Resources page">
                            {places.resources.map((r) => (
                              <option key={r.id} value={`resource:${r.id}`}>
                                Resources: {r.title}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                      </label>
                      {usesTitle(row.target) ? (
                        <label className="block min-w-0 text-sm text-ink">
                          Name people see
                          <input
                            value={row.title}
                            maxLength={row.target.startsWith('poster:') ? 120 : 160}
                            disabled={locked}
                            aria-label={`Name people see for ${row.file.name}`}
                            onChange={(e) => change(row.key, { title: e.target.value })}
                            className={field}
                          />
                        </label>
                      ) : null}
                    </div>
                  )}
                  {note ? <p className="text-sm font-semibold text-ink">⚠ {note}</p> : null}
                </li>
              );
            })}
          </ul>
        </>
      ) : null}

      {running ? (
        <>
          <ProgressBar
            label="Files uploaded"
            percent={(progress.done / Math.max(1, progress.of)) * 100}
            busy
          />
          <p className="text-sm text-ink-soft">Keep this page open.</p>
        </>
      ) : null}
      <p role="status" className="font-semibold text-ink empty:hidden">
        {message}
      </p>
      {rows.length > 0 ? (
        <button
          type="button"
          disabled={running || ready.length === 0}
          onClick={() => void upload()}
          className={buttonClass('primary', 'lg')}
        >
          {running
            ? `Uploading ${Math.min(progress.done + 1, progress.of)} of ${progress.of}`
            : `Upload ${ready.length} ${ready.length === 1 ? 'file' : 'files'}`}
        </button>
      ) : null}
    </div>
  );
}
