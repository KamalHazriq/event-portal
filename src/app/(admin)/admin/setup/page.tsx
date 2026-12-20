import type { Metadata } from 'next';
import Link from 'next/link';

import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { FormPending } from '@/components/FormPending';
import { buttonClass, cardClass } from '@/components/ui/classes';
import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { overlayRaw, parseOverlay } from '@/lib/config-overlay';
import { refreshConfigOverlay } from '@/lib/config-sync';
import { formatLongDate } from '@/lib/time';
import { localDateTime } from '@/modules/reports/logic';
import { cancelSetup, confirmSetup, undoSetup } from '@/modules/setup/actions';
import { CopyPrompt } from '@/modules/setup/components/CopyPrompt';
import { AI_PROMPT, type SetupProblem } from '@/modules/setup/logic';
import { readPending, setupAllowed } from '@/modules/setup/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Set up an event' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : null);

/** "1 day", "3 days". */
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const MESSAGES: Record<string, { text: string; good: boolean }> = {
  read: { text: 'File read. Check the preview below, then confirm.', good: true },
  'no-file': { text: 'Choose the Excel file first.', good: false },
  'too-big': {
    text: 'That file is over 3 MB. Remove pictures from it and try again.',
    good: false,
  },
  'wrong-type': { text: 'Upload the Excel file (.xlsx). Save it as .xlsx first.', good: false },
  unreadable: { text: 'That Excel file could not be read. Save it again as .xlsx.', good: false },
  'too-many': { text: 'Too many uploads. Wait a minute and try again.', good: false },
  cancelled: { text: 'The uploaded file was dropped. Nothing changed.', good: true },
  nothing: { text: 'Nothing to do: upload a file without problems first.', good: false },
  undone: { text: 'Back to the event file’s own agenda.', good: true },
  locked: {
    text: 'This portal keeps its event: set up the new one on its own portal.',
    good: false,
  },
};

function ProblemList({
  title,
  items,
  tone,
}: {
  title: string;
  items: SetupProblem[];
  tone: 'error' | 'warning';
}) {
  if (items.length === 0) return null;
  return (
    <div
      className={`rounded-xl border p-3 ${tone === 'error' ? 'border-danger bg-danger/10' : 'border-warning bg-warning/10'}`}
    >
      <h3 className="font-bold text-ink">
        {title} ({items.length})
      </h3>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-ink">
        {items.slice(0, 40).map((p, i) => (
          <li key={i}>
            <span className="font-semibold">
              {p.sheet}
              {p.row ? `, row ${p.row}` : ''}:
            </span>{' '}
            {p.text}
          </li>
        ))}
      </ul>
      {items.length > 40 ? (
        <p className="mt-1 text-sm text-ink-soft">And {items.length - 40} more.</p>
      ) : null}
    </div>
  );
}

export default async function SetupPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin('/admin/setup');
  await refreshConfigOverlay(true);
  const params = await searchParams;
  const config = getEventConfig();
  const tz = config.event.timezone;
  const pending = await readPending();
  const applied = parseOverlay(overlayRaw()).setup;

  const result = one(params.result);
  const message =
    result === 'applied'
      ? {
          text: `Done. The new event is in${
            Number(one(params.added) ?? 0) + Number(one(params.updated) ?? 0) > 0
              ? `, with ${one(params.added)} people added and ${one(params.updated)} updated`
              : ''
          }. Check the agenda and add speaker photos next.`,
          good: true,
        }
      : result === 'failed'
        ? { text: `It did not fit: ${one(params.problems) ?? ''}`, good: false }
        : result
          ? MESSAGES[result]
          : undefined;

  const sessions = pending?.setup?.days.reduce((n, d) => n + d.sessions.length, 0) ?? 0;

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Set up an event">
        Put the next event in from one Excel file: the event details, agenda, speakers, participants
        and resources. You see a preview first; nothing changes until you confirm.
      </AdminPageHeader>

      {message ? (
        <p
          role="status"
          className={`rounded-xl border p-3 text-ink ${message.good ? 'border-success/60 bg-success/10' : 'border-danger bg-danger/10'}`}
        >
          {message.text}
        </p>
      ) : null}

      <section className={cardClass()} aria-labelledby="step-1">
        <h2 id="step-1" className="font-bold text-ink">
          1. Download the Excel file
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          Start from the current event ({config.event.name}) and change what is new, or start from
          an empty one. Each sheet has the columns we need, and the first sheet explains how to fill
          it in.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {/* Downloads, so plain links. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/api/setup/template" className={buttonClass('primary', 'md')}>
            Download this event
          </a>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/api/setup/template?blank=1" className={buttonClass('secondary', 'md')}>
            Download an empty one
          </a>
        </div>
      </section>

      <section className={cardClass()} aria-labelledby="step-ai">
        <h2 id="step-ai" className="font-bold text-ink">
          Have the information in Word, a PDF or an email? Let an AI chat sort it
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          Copy this prompt into ChatGPT, Claude or Copilot, paste your agenda, speaker list or staff
          list under it, and send. It answers with tables in our columns: paste each one into the
          matching sheet. Check the answer before uploading: AI can misread a time or a name. Avoid
          pasting personal details into a public AI tool your company does not allow.
        </p>
        <CopyPrompt text={AI_PROMPT} />
      </section>

      <section className={cardClass()} aria-labelledby="step-2">
        <h2 id="step-2" className="font-bold text-ink">
          2. Upload the filled-in file
        </h2>
        <form
          action="/api/setup/upload"
          method="post"
          encType="multipart/form-data"
          className="mt-3 flex flex-wrap items-center gap-3"
        >
          <label htmlFor="setup-file" className="sr-only">
            Setup Excel file
          </label>
          <input
            id="setup-file"
            name="file"
            type="file"
            required
            accept=".xlsx"
            className="min-h-11 max-w-full text-sm text-ink file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-lg file:border file:border-line file:bg-canvas file:px-4 file:font-semibold file:text-ink hover:file:border-primary"
          />
          <button type="submit" className={buttonClass('primary', 'lg')}>
            Upload and preview
          </button>
        </form>
      </section>

      {pending ? (
        <section className={cardClass('space-y-3')} aria-labelledby="step-3">
          <h2 id="step-3" className="font-bold text-ink">
            3. Check the preview, then confirm
          </h2>
          <p className="text-sm text-ink-soft">
            {pending.fileName}, uploaded {localDateTime(pending.uploadedAt, tz)} by{' '}
            {pending.uploadedBy}.
          </p>
          <ProblemList
            title="To fix in the file, then upload again"
            items={pending.errors}
            tone="error"
          />
          <ProblemList title="Worth a look" items={pending.warnings} tone="warning" />

          {pending.setup ? (
            <>
              <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ['Event', pending.setup.event.name],
                  [
                    'Dates',
                    pending.setup.event.startDate === pending.setup.event.endDate
                      ? formatLongDate(pending.setup.event.startDate, tz)
                      : `${formatLongDate(pending.setup.event.startDate, tz)} to ${formatLongDate(pending.setup.event.endDate, tz)}`,
                  ],
                  ['Venue', pending.setup.event.venue],
                  [
                    'In the file',
                    [
                      count(pending.setup.days.length, 'day'),
                      count(sessions, 'session'),
                      count(pending.setup.speakers.length, 'speaker'),
                      count(pending.participants.length, 'participant'),
                      count(pending.setup.resources.length, 'resource'),
                    ].join(', '),
                  ],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-line bg-canvas p-3">
                    <dt className="text-xs font-semibold text-ink-soft">{label}</dt>
                    <dd className="mt-1 text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
              {pending.setup.days.map((day) => (
                <details key={day.id} className="rounded-xl border border-line bg-canvas p-3">
                  <summary className="cursor-pointer font-semibold text-ink">
                    {day.label}, {formatLongDate(day.date, tz)} ({day.sessions.length} sessions)
                  </summary>
                  <ul className="mt-2 space-y-1 text-sm text-ink">
                    {day.sessions.map((s) => (
                      <li key={s.id}>
                        <span className="tabular-nums text-ink-soft">
                          {s.start}–{s.end}
                        </span>{' '}
                        <span className="font-semibold">{s.title}</span>{' '}
                        <span className="text-ink-soft">
                          ({s.type}
                          {s.room ? `, ${s.room}` : ''}
                          {s.feedbackEnabled ? ', feedback' : ''})
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
              {setupAllowed() ? (
                <div className="rounded-xl border border-warning bg-warning/10 p-3">
                  <p className="text-sm text-ink">
                    <strong>This replaces the current event for everyone</strong>: the agenda,
                    speakers, resources and event details. Participants in the file are added or
                    updated by staff number; nobody is removed. Photos, comments, feedback and
                    points from the last event are not cleared, so download the{' '}
                    <Link href="/admin/reports" className="font-semibold text-primary underline">
                      report and photos
                    </Link>{' '}
                    first.
                  </p>
                  <form action={confirmSetup} className="mt-3 space-y-3">
                    <FormPending label="Setting up" />
                    <label className="flex items-start gap-2 text-sm text-ink">
                      <input type="checkbox" name="backedUp" required className="mt-1 size-4" />I
                      have downloaded the report and photos of the last event, or there is nothing
                      to keep.
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button type="submit" className={buttonClass('primary', 'lg')}>
                        Confirm: use this event
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                <div className="rounded-xl border border-line bg-canvas p-3">
                  <p className="text-sm text-ink">
                    <strong>This portal keeps {config.event.name} as it is</strong>, so a new event
                    cannot replace it here. The file above checks out: a new event gets its own
                    portal (a copy of this one, with its own address and database), and you upload
                    this same file there. See &quot;A new event on its own portal&quot; in
                    docs/REUSING.md.
                  </p>
                </div>
              )}
            </>
          ) : null}
          <form action={cancelSetup}>
            <button type="submit" className={buttonClass('secondary', 'md')}>
              Drop this file
            </button>
          </form>
        </section>
      ) : null}

      {applied ? (
        <section className={cardClass()} aria-labelledby="applied">
          <h2 id="applied" className="font-bold text-ink">
            The event now comes from a setup file
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Put in
            {applied.appliedAt ? ` ${localDateTime(applied.appliedAt, tz)}` : ''}
            {applied.appliedBy ? ` by ${applied.appliedBy}` : ''}. Next:{' '}
            <Link href="/admin/agenda" className="font-semibold text-primary">
              Agenda
            </Link>{' '}
            for speaker photos and slides,{' '}
            <Link href="/admin/event-info" className="font-semibold text-primary">
              Event info
            </Link>{' '}
            for Know before you go.
          </p>
          <form action={undoSetup} className="mt-3">
            <p className="text-sm text-ink-soft">
              Undo goes back to the event file’s own agenda. Agenda edits made since go too;
              participants stay.
            </p>
            <button type="submit" className={buttonClass('secondary', 'md', 'mt-2')}>
              Undo the setup
            </button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
