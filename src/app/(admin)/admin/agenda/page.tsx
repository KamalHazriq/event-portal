import type { Metadata } from 'next';
import Link from 'next/link';

import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { overlayRaw, parseOverlay } from '@/lib/config-overlay';
import { refreshConfigOverlay } from '@/lib/config-sync';
import { sessionTypes } from '@/lib/event-schema';
import { formatLongDate, formatTimeRange } from '@/lib/time';
import {
  addSession,
  addSpeaker,
  deleteSession,
  deleteSpeaker,
  saveSession,
  revealSpeaker,
  saveSpeaker,
} from '@/modules/content/actions';
import { sessionTypeLabel } from '@/modules/schedule/logic';
import { SpeakerPicker } from '@/modules/content/components/SpeakerPicker';
import { SpeakerPhotoInput } from '@/modules/content/components/SpeakerPhotoInput';
import { speakerPhoto } from '@/modules/schedule/speakers';
import { uploadIdFromUrl } from '@/modules/uploads/logic';
import { FormPending } from '@/components/FormPending';
import { buttonClass } from '@/components/ui/classes';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Agenda' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '');

const input =
  'mt-1 block min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-ink';
const label = 'block text-sm font-semibold text-ink';
const primaryButton = buttonClass('primary', 'lg');
const quietButton = buttonClass('secondary', 'md');

/** What happened to a session's slides, after the upload page sends you back. */
const SLIDES_MESSAGES: Record<string, string> = {
  ok: 'Slides saved. "Open the slides" shows on the session page now.',
  removed: 'Slides removed.',
  'too-big': 'Not saved: that file is over 8 MB. In PowerPoint, Save as PDF with "Minimum size".',
  'wrong-type': 'Not saved: upload a PDF. In PowerPoint, File, Save as, PDF.',
  'no-file': 'Not saved: choose a PDF first.',
  'too-many': 'Not saved: too many uploads in a row. Wait a few minutes.',
  full: 'Not saved: the file list is full. Remove an old file in Event info, Resources.',
  failed: 'Not saved: that session could not be found. Reload the page.',
};

/** What happened to a speaker photo, after the upload page sends you back. */
const PHOTO_MESSAGES: Record<string, string> = {
  ok: 'Photo saved. It shows on the Speakers page now.',
  removed: 'Photo removed.',
  'too-big': 'Not saved: that photo is over 8 MB.',
  'wrong-type': 'Not saved: use a JPEG, PNG or WEBP photo.',
  'no-file': 'Not saved: choose a photo first.',
  'too-many': 'Not saved: too many uploads in a row. Wait a few minutes.',
  full: 'Not saved: the file list is full. Remove an old file in Event info, Resources.',
  failed: 'Not saved: that speaker could not be found. Reload the page.',
};

function Badge({
  children,
  tone = 'plain',
}: {
  children: React.ReactNode;
  tone?: 'plain' | 'warn';
}) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-bold ${
        tone === 'warn' ? 'bg-warning/20 text-ink' : 'bg-muted text-ink-soft'
      }`}
    >
      {children}
    </span>
  );
}

export default async function AgendaEditorPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin('/admin/agenda');
  await refreshConfigOverlay(true);
  const params = await searchParams;
  const config = getEventConfig();
  const overlay = parseOverlay(overlayRaw());
  const tz = config.event.timezone;

  const added = new Set((overlay.addedSessions ?? []).map((a) => a.session.id));
  const addedSpeakers = new Set((overlay.addedSpeakers ?? []).map((s) => s.id));
  const open = first(params.open);
  const openSpeaker = first(params.openSpeaker);
  const photoResult = first(params.photo);
  const slidesResult = first(params.slides);
  const speakerUse = new Map<string, number>();
  for (const day of config.days) {
    for (const s of day.sessions) {
      for (const id of s.speakerIds) speakerUse.set(id, (speakerUse.get(id) ?? 0) + 1);
    }
  }

  return (
    <div className="space-y-8">
      <AdminPageHeader title="Agenda">
        Edit, hide or add sessions. Changes show on phones and the big screen within seconds. Times
        are 24 hour (14:30).
      </AdminPageHeader>

      {params.saved ? (
        <p
          role="status"
          className="rounded-lg border border-success bg-success/10 p-3 font-semibold text-ink"
        >
          Saved. It is live now.
        </p>
      ) : null}
      {params.error ? (
        <div role="alert" className="rounded-lg border-2 border-warning bg-warning/10 p-3 text-ink">
          <p className="font-bold">That was not saved.</p>
          <ul className="mt-1 list-disc pl-5">
            {first(params.error)
              .split(' | ')
              .map((line) => (
                <li key={line}>{line}</li>
              ))}
          </ul>
        </div>
      ) : null}

      <nav aria-label="Jump to" className="flex flex-wrap gap-2">
        {config.days.map((day) => (
          <a
            key={day.id}
            href={`#day-${day.id}`}
            className="pressable rounded-full border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink no-underline hover:border-primary"
          >
            {day.label}
          </a>
        ))}
        <a
          href="#speakers"
          className="pressable rounded-full border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink no-underline hover:border-primary"
        >
          Speakers
        </a>
      </nav>

      {config.days.map((day) => (
        <section
          key={day.id}
          id={`day-${day.id}`}
          aria-labelledby={`h-${day.id}`}
          className="scroll-mt-24"
        >
          <h2 id={`h-${day.id}`} className="text-xl font-bold text-ink">
            {day.label}
            <span className="ml-2 text-sm font-normal text-ink-soft">
              {formatLongDate(day.date, tz)}
            </span>
          </h2>

          <details
            id={`add-${day.id}`}
            className="mt-3 rounded-xl border border-dashed border-line bg-surface"
          >
            <summary className="cursor-pointer px-4 py-3 font-semibold text-ink">
              + Add a session to {day.label}
            </summary>
            <form action={addSession} className="space-y-3 border-t border-line p-4">
              <FormPending label="Adding the session" />
              <input type="hidden" name="dayId" value={day.id} />
              <label className={label}>
                Title
                <input name="title" required maxLength={160} className={input} />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className={label}>
                  Starts
                  <input name="start" type="time" required className={input} />
                </label>
                <label className={label}>
                  Ends
                  <input name="end" type="time" required className={input} />
                </label>
              </div>
              <label className={label}>
                Room
                <input name="room" maxLength={120} className={input} />
              </label>
              <label className={label}>
                Type
                <select name="type" defaultValue="talk" className={input}>
                  {sessionTypes.map((t) => (
                    <option key={t} value={t}>
                      {sessionTypeLabel(t)}
                    </option>
                  ))}
                </select>
              </label>
              <label className={label}>
                About it (optional)
                <textarea name="description" rows={3} maxLength={1500} className={input} />
              </label>
              <label className="flex min-h-11 items-center gap-3 text-ink">
                <input type="checkbox" name="feedback" className="size-5" />
                Ask for feedback after it
              </label>
              <button type="submit" className={primaryButton}>
                Add session
              </button>
            </form>
          </details>

          <ul className="mt-3 space-y-2">
            {[...day.sessions]
              .sort((a, b) => a.start.localeCompare(b.start))
              .map((s) => {
                const edited = Boolean(overlay.sessions?.[s.id]);
                const isAdded = added.has(s.id);
                return (
                  <li key={s.id}>
                    <details
                      id={`s-${s.id}`}
                      open={open === s.id}
                      className={`rounded-xl border bg-surface ${s.hidden ? 'border-dashed border-line opacity-80' : 'border-line'}`}
                    >
                      <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                        <span className="font-mono text-sm font-semibold tabular-nums text-ink-soft">
                          {formatTimeRange(s.start, s.end)}
                        </span>
                        <span className="min-w-[12rem] flex-1 font-semibold text-ink">
                          {s.title}
                        </span>
                        {s.slidesUrl ? <Badge>Slides</Badge> : null}
                        {s.hidden ? <Badge tone="warn">Hidden</Badge> : null}
                        {isAdded ? <Badge>Added</Badge> : edited ? <Badge>Edited</Badge> : null}
                      </summary>

                      <form action={saveSession} className="space-y-3 border-t border-line p-4">
                        <FormPending label="Saving" />
                        <input type="hidden" name="id" value={s.id} />
                        <label className={label}>
                          Title
                          <input
                            name="title"
                            required
                            maxLength={160}
                            defaultValue={s.title}
                            className={input}
                          />
                        </label>
                        <div className="grid grid-cols-2 gap-3">
                          <label className={label}>
                            Starts
                            <input
                              name="start"
                              type="time"
                              required
                              defaultValue={s.start}
                              className={input}
                            />
                          </label>
                          <label className={label}>
                            Ends
                            <input
                              name="end"
                              type="time"
                              required
                              defaultValue={s.end}
                              className={input}
                            />
                          </label>
                        </div>
                        <label className={label}>
                          Room
                          <input
                            name="room"
                            maxLength={120}
                            defaultValue={s.room}
                            className={input}
                          />
                        </label>
                        <label className={label}>
                          Type
                          <select name="type" defaultValue={s.type} className={input}>
                            {sessionTypes.map((t) => (
                              <option key={t} value={t}>
                                {sessionTypeLabel(t)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className={label}>
                          About it
                          <textarea
                            name="description"
                            rows={3}
                            maxLength={1500}
                            defaultValue={s.description}
                            className={input}
                          />
                        </label>
                        <label className={label}>
                          Slides or handout link (optional)
                          <input
                            name="slidesUrl"
                            maxLength={600}
                            defaultValue={s.slidesUrl ?? ''}
                            placeholder="https://… or upload a PDF below"
                            className={input}
                          />
                          <span className="mt-1 block text-xs font-normal text-ink-soft">
                            Shows as a button on the session page. Upload a PDF under this form, or
                            paste a link here. Empty removes it.
                          </span>
                        </label>
                        <label className={label}>
                          Button label (optional)
                          <input
                            name="slidesLabel"
                            maxLength={40}
                            defaultValue={s.slidesLabel ?? ''}
                            placeholder="Open the slides"
                            className={input}
                          />
                          <span className="mt-1 block text-xs font-normal text-ink-soft">
                            For example &ldquo;Open the report&rdquo;. Empty shows &ldquo;Open the
                            slides&rdquo;.
                          </span>
                        </label>
                        <label className={label}>
                          Summary poster (optional)
                          <input
                            name="posterUrl"
                            maxLength={600}
                            defaultValue={s.posterUrl ?? ''}
                            placeholder="https://… or an uploaded file"
                            className={input}
                          />
                          <span className="mt-1 block text-xs font-normal text-ink-soft">
                            <Link
                              href={`/admin/event-info?tab=resources&for=${encodeURIComponent(`session:${s.id}`)}#upload`}
                              className="font-semibold text-primary"
                            >
                              Upload a poster
                            </Link>{' '}
                            (PDF or image): it is added here for you. Empty removes it.
                          </span>
                        </label>
                        <label className={label}>
                          Poster name (optional)
                          <input
                            name="posterLabel"
                            maxLength={120}
                            defaultValue={s.posterLabel ?? ''}
                            placeholder="Group A: their title"
                            className={input}
                          />
                          <span className="mt-1 block text-xs font-normal text-ink-soft">
                            Shown on the Recap page. Empty shows the session title.
                          </span>
                        </label>
                        {/* More posters: one per group when several groups present. */}
                        <fieldset className="space-y-2">
                          <legend className="text-sm font-semibold text-ink">
                            More posters for this session
                          </legend>
                          {(s.morePosters ?? []).map((p, k) => (
                            <div key={`${p.url}-${k}`} className="grid gap-2 sm:grid-cols-2">
                              <label className={label}>
                                Poster {k + 2} name
                                <input
                                  name="morePosterLabel"
                                  maxLength={120}
                                  defaultValue={p.label}
                                  placeholder={`Group ${String.fromCharCode(66 + k)}: their title`}
                                  className={input}
                                />
                              </label>
                              <label className={label}>
                                Poster {k + 2} link
                                <input
                                  name="morePosterUrl"
                                  maxLength={600}
                                  defaultValue={p.url}
                                  className={input}
                                />
                              </label>
                            </div>
                          ))}
                          <p className="text-xs text-ink-soft">
                            <Link
                              href={`/admin/event-info?tab=resources&for=${encodeURIComponent(`poster:${s.id}`)}#upload`}
                              className="font-semibold text-primary"
                            >
                              Upload one more poster
                            </Link>{' '}
                            (a picture): its title becomes its name. Empty link removes a poster.
                          </p>
                        </fieldset>

                        <SpeakerPicker
                          options={config.speakers.map((p) => ({
                            id: p.id,
                            name: p.name,
                            title: p.title,
                          }))}
                          chosen={s.speakerIds}
                        />

                        <div className="space-y-1">
                          <label className="flex min-h-11 items-center gap-3 text-ink">
                            <input
                              type="checkbox"
                              name="show"
                              defaultChecked={!s.hidden}
                              className="size-5"
                            />
                            Show on the agenda
                          </label>
                          <label className="flex min-h-11 items-center gap-3 text-ink">
                            <input
                              type="checkbox"
                              name="feedback"
                              defaultChecked={s.feedbackEnabled}
                              className="size-5"
                            />
                            Ask for feedback after it (a &ldquo;Rate this session&rdquo; button, and
                            a reminder when it ends)
                          </label>
                          <label className="flex min-h-11 items-center gap-3 text-ink">
                            <input
                              type="checkbox"
                              name="qa"
                              defaultChecked={s.qaEnabled}
                              className="size-5"
                            />
                            Questions and polls on this session (shows the Slido button, or the
                            backup Q&amp;A)
                          </label>
                        </div>

                        <button type="submit" className={primaryButton}>
                          Save this session
                        </button>
                      </form>

                      {/* Slides as a PDF, straight onto the session's "Open the slides" button. */}
                      <div className="space-y-2 border-t border-line p-4">
                        <p className="font-semibold text-ink">Slides (PDF)</p>
                        {open === s.id && SLIDES_MESSAGES[slidesResult] ? (
                          <p role="status" className="font-semibold text-ink">
                            {SLIDES_MESSAGES[slidesResult]}
                          </p>
                        ) : null}
                        {s.slidesUrl ? (
                          <p className="text-sm text-ink">
                            <a
                              href={s.slidesUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-primary"
                            >
                              {uploadIdFromUrl(s.slidesUrl)
                                ? 'Open the uploaded slides'
                                : 'Open the slides link'}
                            </a>
                          </p>
                        ) : (
                          <p className="text-sm text-ink-soft">No slides yet.</p>
                        )}
                        <form
                          action="/api/uploads"
                          method="post"
                          encType="multipart/form-data"
                          className="flex flex-wrap items-end gap-2"
                        >
                          <input type="hidden" name="for" value={`slides:${s.id}`} />
                          <label className="min-w-0 grow text-sm text-ink">
                            <span className="sr-only">Slides PDF for {s.title}</span>
                            <input
                              type="file"
                              name="file"
                              accept="application/pdf,.pdf"
                              required
                              className="block w-full text-sm text-ink"
                            />
                          </label>
                          <button type="submit" className={buttonClass('secondary', 'md')}>
                            {uploadIdFromUrl(s.slidesUrl ?? '')
                              ? 'Replace the slides'
                              : 'Upload the slides'}
                          </button>
                        </form>
                        {uploadIdFromUrl(s.slidesUrl ?? '') ? (
                          <form action="/api/uploads" method="post" encType="multipart/form-data">
                            <input type="hidden" name="for" value={`slides:${s.id}`} />
                            <input type="hidden" name="intent" value="remove" />
                            <button type="submit" className={quietButton}>
                              Remove the slides
                            </button>
                          </form>
                        ) : null}
                        <p className="text-xs text-ink-soft">
                          PDF up to 8 MB. In PowerPoint: File, Save as, PDF. Anyone with the event
                          code can open it, so leave out anything confidential.
                        </p>
                      </div>

                      {isAdded ? (
                        <form action={deleteSession} className="border-t border-line p-4">
                          <FormPending label="Deleting" />
                          <input type="hidden" name="id" value={s.id} />
                          <button type="submit" className={quietButton}>
                            Delete this session
                          </button>
                        </form>
                      ) : null}
                    </details>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}

      <section id="speakers" aria-labelledby="h-speakers" className="scroll-mt-24">
        <h2 id="h-speakers" className="text-xl font-bold text-ink">
          Speakers
        </h2>
        <p className="mt-1 text-ink-soft">
          Fill in real names and titles here. To put a speaker on a session, tick them in that
          session above.
        </p>

        <details className="mt-3 rounded-xl border border-dashed border-line bg-surface">
          <summary className="cursor-pointer px-4 py-3 font-semibold text-ink">
            + Add a speaker
          </summary>
          <form action={addSpeaker} className="space-y-3 border-t border-line p-4">
            <FormPending label="Adding the speaker" />
            <label className={label}>
              Name
              <input name="name" required maxLength={120} className={input} />
            </label>
            <label className={label}>
              Title
              <input name="title" maxLength={200} className={input} />
            </label>
            <label className={label}>
              Organisation
              <input name="organisation" maxLength={160} className={input} />
            </label>
            <label className={label}>
              Short bio (optional)
              <textarea name="bio" rows={3} maxLength={1200} className={input} />
            </label>
            <button type="submit" className={primaryButton}>
              Add speaker
            </button>
          </form>
        </details>

        {/* One press reveals a mystery speaker, without opening their form. */}
        {config.speakers.some((p) => p.mystery) ? (
          <div className="mt-3 rounded-xl border border-[#E2A93B] bg-[#E2A93B]/10 p-4">
            <p className="font-semibold text-ink">Mystery speakers</p>
            <p className="text-sm text-ink-soft">
              Reveal shows their name, photo and bio everywhere at once.
            </p>
            <ul className="mt-2 space-y-2">
              {config.speakers
                .filter((p) => p.mystery)
                .map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-ink">{p.name}</span>
                    <form action={revealSpeaker}>
                      <input type="hidden" name="id" value={p.id} />
                      <button type="submit" className={primaryButton}>
                        Reveal {p.name}
                      </button>
                    </form>
                  </li>
                ))}
            </ul>
          </div>
        ) : null}

        <ul className="mt-3 space-y-2">
          {config.speakers.map((p) => {
            const uses = speakerUse.get(p.id) ?? 0;
            return (
              <li key={p.id}>
                <details
                  id={`p-${p.id}`}
                  open={openSpeaker === p.id}
                  className="rounded-xl border border-line bg-surface"
                >
                  <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                    <span className="min-w-[12rem] flex-1 font-semibold text-ink">
                      {p.name}
                      {p.title ? (
                        <span className="font-normal text-ink-soft">, {p.title}</span>
                      ) : null}
                    </span>
                    <span className="text-xs text-ink-soft">
                      {uses === 0
                        ? 'on no session'
                        : `on ${uses} ${uses === 1 ? 'session' : 'sessions'}`}
                    </span>
                    {p.mystery ? <Badge>Mystery</Badge> : null}
                    {addedSpeakers.has(p.id) ? (
                      <Badge>Added</Badge>
                    ) : overlay.speakers?.[p.id] ? (
                      <Badge>Edited</Badge>
                    ) : null}
                  </summary>
                  <form action={saveSpeaker} className="space-y-3 border-t border-line p-4">
                    <FormPending label="Saving" />
                    <input type="hidden" name="id" value={p.id} />
                    <label className={label}>
                      Name
                      <input
                        name="name"
                        required
                        maxLength={120}
                        defaultValue={p.name}
                        className={input}
                      />
                    </label>
                    <label className={label}>
                      Title
                      <input
                        name="title"
                        maxLength={200}
                        defaultValue={p.title}
                        className={input}
                      />
                    </label>
                    <label className={label}>
                      Organisation
                      <input
                        name="organisation"
                        maxLength={160}
                        defaultValue={p.organisation}
                        className={input}
                      />
                    </label>
                    <label className={label}>
                      Short bio
                      <textarea
                        name="bio"
                        rows={3}
                        maxLength={1200}
                        defaultValue={p.bio}
                        className={input}
                      />
                    </label>
                    <label className="flex items-start gap-3 text-ink">
                      <input
                        type="checkbox"
                        name="mystery"
                        defaultChecked={p.mystery === true}
                        className="mt-1 size-5 shrink-0"
                      />
                      <span>
                        <span className="font-semibold">Mystery speaker</span>
                        <span className="block text-sm text-ink-soft">
                          Attendees see &quot;Mystery speaker&quot; with a question mark: no name,
                          photo or bio anywhere in the portal or on the big screen. The emcee
                          introduces them on stage.
                        </span>
                      </span>
                    </label>
                    <button type="submit" className={primaryButton}>
                      Save this speaker
                    </button>
                  </form>
                  <div className="space-y-3 border-t border-line p-4">
                    {openSpeaker === p.id && PHOTO_MESSAGES[photoResult] ? (
                      <p role="status" className="font-semibold text-ink">
                        {PHOTO_MESSAGES[photoResult]}
                      </p>
                    ) : null}
                    <div className="flex items-start gap-3">
                      {speakerPhoto(p.photoPath) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={speakerPhoto(p.photoPath) ?? ''}
                          alt={`Photo of ${p.name}`}
                          width={64}
                          height={64}
                          className="size-16 shrink-0 rounded-full border border-line object-cover"
                        />
                      ) : (
                        <span className="grid size-16 shrink-0 place-items-center rounded-full border border-dashed border-line text-xs text-ink-soft">
                          No photo
                        </span>
                      )}
                      <form
                        action="/api/uploads"
                        method="post"
                        encType="multipart/form-data"
                        className="min-w-0 grow space-y-2"
                      >
                        <FormPending label="Uploading" />
                        <input type="hidden" name="for" value={`speaker:${p.id}`} />
                        <SpeakerPhotoInput id={`photo-${p.id}`} />
                        <button type="submit" className={buttonClass('secondary', 'md')}>
                          {p.photoPath ? 'Replace the photo' : 'Upload the photo'}
                        </button>
                      </form>
                    </div>
                    {uploadIdFromUrl(p.photoPath ?? '') ? (
                      <form action="/api/uploads" method="post" encType="multipart/form-data">
                        <input type="hidden" name="for" value={`speaker:${p.id}`} />
                        <input type="hidden" name="intent" value="remove" />
                        <button type="submit" className={quietButton}>
                          Remove the photo
                        </button>
                      </form>
                    ) : null}
                  </div>
                  {addedSpeakers.has(p.id) ? (
                    <form action={deleteSpeaker} className="border-t border-line p-4">
                      <FormPending label="Deleting" />
                      <input type="hidden" name="id" value={p.id} />
                      <button type="submit" className={quietButton}>
                        Delete this speaker
                      </button>
                    </form>
                  ) : null}
                </details>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
