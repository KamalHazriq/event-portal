import { isPlaceholderUrl, linkForEditor } from '@/lib/placeholder';
import type { Metadata } from 'next';
import Link from 'next/link';

import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { overlayRaw, parseOverlay } from '@/lib/config-overlay';
import { refreshConfigOverlay } from '@/lib/config-sync';
import {
  resetContent,
  resetInfo,
  saveDepartments,
  saveEventDetails,
  saveInfo,
  saveResources,
} from '@/modules/content/actions';
import { FormPending } from '@/components/FormPending';
import { buttonClass } from '@/components/ui/classes';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { getData } from '@/data';
import { formatBytes, uploadUrl } from '@/modules/uploads/logic';
import { ManyUploads } from '@/modules/uploads/components/ManyUploads';
import { postersOf } from '@/modules/recap/logic';
import { setSplash, setStyle, setTextSize } from '@/modules/look/actions';
import { readSplashOn, readStyle, readTextSize } from '@/modules/look/server';
import { TEXT_SIZES, type TextSize } from '@/lib/look';
import { STYLE_INFO, STYLES } from '@/lib/look';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Event info' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const TABS = [
  ['details', 'Event details'],
  ['info', 'Know before you go'],
  ['resources', 'Resources'],
  ['departments', 'Departments'],
] as const;

const UPLOAD_MESSAGES: Record<string, { text: string; good: boolean }> = {
  ok: { text: 'Uploaded and added. Attendees can open it now.', good: true },
  stored: { text: 'Uploaded. Copy its link below to use it.', good: true },
  removed: { text: 'Removed, and taken off where it was used.', good: true },
  'too-big': { text: 'That file is over 8 MB. Make it smaller and try again.', good: false },
  'wrong-type': { text: 'Only PDF or image files. Share slides as a link.', good: false },
  'no-file': { text: 'Choose a file first.', good: false },
  'too-many': { text: 'Too many uploads in a row. Wait a few minutes.', good: false },
  full: { text: 'The file list is full. Remove one first.', good: false },
};

const first = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '');

const input =
  'mt-1 block min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-ink';
const label = 'block text-sm font-semibold text-ink';
const primaryButton = buttonClass('primary', 'lg', 'hover:opacity-90');
const card = 'rounded-xl border border-line bg-surface p-4 sm:p-5';

function Section({
  id,
  title,
  hint,
  children,
}: {
  id: string;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`h-${id}`} className="scroll-mt-24">
      <h2 id={`h-${id}`} className="text-xl font-bold text-ink">
        {title}
      </h2>
      {hint ? <p className="mt-1 text-ink-soft">{hint}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export default async function EventInfoEditorPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requireAdmin('/admin/event-info');
  await refreshConfigOverlay(true);
  const params = await searchParams;
  const config = getEventConfig();
  const overlayNow = parseOverlay(overlayRaw());
  const edited = Object.keys(overlayNow).length > 0;
  const infoEdited = overlayNow.info !== undefined;
  const { event, branding, info, resources, departments } = config;
  const slido = config.integrations.slido;
  const wanted = first(params.tab);
  const tab = TABS.some(([id]) => id === wanted) ? wanted : 'details';
  const uploads = tab === 'resources' ? await getData().uploads.list() : [];
  const splashOn = tab === 'details' ? await readSplashOn() : true;
  const style = tab === 'details' ? await readStyle() : null;
  const textSize = tab === 'details' ? await readTextSize() : 'standard';

  return (
    <div className="space-y-10">
      <AdminPageHeader title="Event info" />

      {params.saved ? (
        <p
          role="status"
          className="rounded-lg border border-success bg-success/10 p-3 font-semibold text-ink"
        >
          Saved. It is live now.
        </p>
      ) : null}
      {params.reset ? (
        <p
          role="status"
          className="rounded-lg border border-success bg-success/10 p-3 font-semibold text-ink"
        >
          Reset. Everything is back to the event file.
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

      <nav aria-label="Parts of the event info" className="flex flex-wrap gap-2">
        {TABS.map(([id, text]) => (
          <Link
            key={id}
            href={`/admin/event-info?tab=${id}`}
            aria-current={tab === id ? 'page' : undefined}
            className={`pressable rounded-full border px-4 py-2 text-sm font-semibold no-underline transition-colors ${
              tab === id
                ? 'border-primary bg-primary text-on-primary'
                : 'border-line bg-surface text-ink hover:border-primary'
            }`}
          >
            {text}
          </Link>
        ))}
      </nav>

      {tab === 'details' ? (
        <>
          <Section
            id="details"
            title="Event details"
            hint="Shown at the top and foot of every page and on the big screen."
          >
            <form action={saveEventDetails} className={`${card} space-y-3`}>
              <FormPending label="Saving" />
              <label className={label}>
                Event name
                <input
                  name="name"
                  required
                  maxLength={160}
                  defaultValue={event.name}
                  className={input}
                />
              </label>
              <label className={label}>
                Short name
                <input
                  name="shortName"
                  required
                  maxLength={60}
                  defaultValue={event.shortName}
                  className={input}
                />
              </label>
              <label className={label}>
                Tagline
                <input
                  name="tagline"
                  maxLength={200}
                  defaultValue={event.tagline}
                  className={input}
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={label}>
                  Venue
                  <input
                    name="venue"
                    required
                    maxLength={200}
                    defaultValue={event.venue}
                    className={input}
                  />
                </label>
                <label className={label}>
                  City
                  <input name="city" maxLength={120} defaultValue={event.city} className={input} />
                </label>
              </div>
              <label className={label}>
                Help line (under the footer)
                <input
                  name="helpText"
                  maxLength={300}
                  defaultValue={event.helpText}
                  className={input}
                />
              </label>
              <label className={label}>
                Footer credit
                <input
                  name="footerText"
                  maxLength={200}
                  defaultValue={branding.footerText}
                  className={input}
                />
              </label>
              <label className={label}>
                Credit line (on the opening splash and at the foot of Home; empty hides it)
                <input
                  name="creditLine"
                  maxLength={160}
                  defaultValue={branding.creditLine}
                  className={input}
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={label}>
                  Slido link
                  <input
                    name="slidoUrl"
                    type="url"
                    maxLength={300}
                    defaultValue={slido?.eventUrl ?? ''}
                    className={input}
                  />
                </label>
                <label className={label}>
                  Slido code
                  <input
                    name="slidoCode"
                    maxLength={40}
                    defaultValue={slido?.eventCode ?? ''}
                    className={input}
                  />
                </label>
              </div>
              <button type="submit" className={primaryButton}>
                Save the event details
              </button>
            </form>
          </Section>

          <Section
            id="splash"
            title="Opening splash"
            hint="The logo, name and dates, shown for 2.5 seconds when a phone first opens the portal."
          >
            <div className={`${card} flex flex-wrap items-center justify-between gap-3`}>
              <p className="font-semibold text-ink">{splashOn ? 'On' : 'Off'}</p>
              <form action={setSplash}>
                <FormPending label="Saving" />
                <input type="hidden" name="mode" value={splashOn ? 'off' : 'on'} />
                <button type="submit" className={buttonClass('secondary', 'md')}>
                  {splashOn ? 'Turn it off' : 'Turn it on'}
                </button>
              </form>
            </div>
          </Section>

          <Section id="text-size" title="Text size" hint="On every attendee page.">
            <div className={`${card} flex flex-wrap gap-2`}>
              {(Object.keys(TEXT_SIZES) as TextSize[]).map((size) => {
                const current = size === textSize;
                return (
                  <form key={size} action={setTextSize}>
                    <FormPending label="Saving" />
                    <input type="hidden" name="size" value={size} />
                    <button
                      type="submit"
                      aria-pressed={current}
                      className={buttonClass(current ? 'primary' : 'secondary', 'md')}
                    >
                      {TEXT_SIZES[size].label}
                    </button>
                  </form>
                );
              })}
            </div>
          </Section>

          <Section
            id="look"
            title="Portal style"
            hint="Changes every attendee page and the big screen at once."
          >
            <div className={`${card} flex flex-wrap gap-2`}>
              {STYLES.map((option) => {
                const current = option === style;
                return (
                  <form key={option} action={setStyle}>
                    <input type="hidden" name="style" value={option} />
                    <button
                      type="submit"
                      disabled={current}
                      aria-pressed={current}
                      title={STYLE_INFO[option].description}
                      className={`min-h-11 rounded-lg border px-4 text-sm font-semibold ${
                        current
                          ? 'border-[#E2A93B] bg-[#E2A93B]/15 text-ink'
                          : 'border-line text-ink hover:border-primary'
                      }`}
                    >
                      {STYLE_INFO[option].title}
                      {current ? <span className="sr-only"> (in use)</span> : null}
                    </button>
                  </form>
                );
              })}
            </div>
          </Section>
        </>
      ) : null}

      {tab === 'info' ? (
        <>
          <Section
            id="info"
            title="Know before you go"
            hint="A line with nothing after its label reads “Coming soon” for attendees. Tick Remove to take a line off."
          >
            <form action={saveInfo} className="space-y-4">
              <FormPending label="Saving" />
              <div className={`${card} space-y-3`}>
                <label className={label}>
                  Page title
                  <input
                    name="title"
                    maxLength={80}
                    defaultValue={info?.title ?? 'Know before you go'}
                    className={input}
                  />
                </label>
                <label className={label}>
                  Opening line
                  <textarea
                    name="intro"
                    rows={2}
                    maxLength={600}
                    defaultValue={info?.intro ?? ''}
                    className={input}
                  />
                </label>
              </div>

              {(info?.sections ?? []).map((section, i) => (
                <fieldset key={section.id} className={`${card} space-y-3`}>
                  <legend className="px-1 text-lg font-bold text-ink">{section.heading}</legend>
                  <input type="hidden" name={`s${i}.id`} value={section.id} />
                  <label className={label}>
                    Heading
                    <input
                      name={`s${i}.heading`}
                      maxLength={100}
                      defaultValue={section.heading}
                      className={input}
                    />
                  </label>
                  <label className={label}>
                    Text under the heading
                    <textarea
                      name={`s${i}.body`}
                      rows={2}
                      maxLength={2000}
                      defaultValue={section.body}
                      className={input}
                    />
                  </label>
                  {[...section.items, { label: '', text: '' }, { label: '', text: '' }].map(
                    (item, j) => (
                      <div
                        key={j}
                        className="grid gap-2 rounded-lg border border-line p-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end"
                      >
                        <label className={label}>
                          {j < section.items.length ? 'Label' : 'New label'}
                          <input
                            name={`s${i}.i${j}.label`}
                            maxLength={80}
                            defaultValue={item.label}
                            className={input}
                          />
                        </label>
                        <label className={label}>
                          {j < section.items.length ? 'Text' : 'New text'}
                          <input
                            name={`s${i}.i${j}.text`}
                            maxLength={400}
                            defaultValue={item.text}
                            className={input}
                          />
                        </label>
                        {j < section.items.length ? (
                          <label className="flex min-h-11 items-center gap-2 text-sm text-ink">
                            <input type="checkbox" name={`s${i}.i${j}.remove`} className="size-5" />
                            Remove
                          </label>
                        ) : null}
                      </div>
                    ),
                  )}
                  <label className="flex min-h-11 items-center gap-3 text-ink">
                    <input type="checkbox" name={`s${i}.remove`} className="size-5" />
                    Remove this whole section
                  </label>
                </fieldset>
              ))}

              <fieldset className={`${card} space-y-3`}>
                <legend className="px-1 text-lg font-bold text-ink">Add a section</legend>
                <label className={label}>
                  New section heading
                  <input name="new.heading" maxLength={100} className={input} />
                </label>
                <label className={label}>
                  Text under it (optional)
                  <textarea name="new.body" rows={2} maxLength={2000} className={input} />
                </label>
                {[0, 1].map((j) => (
                  <div key={j} className="grid gap-2 sm:grid-cols-[10rem_1fr]">
                    <label className={label}>
                      Label
                      <input name={`new.i${j}.label`} maxLength={80} className={input} />
                    </label>
                    <label className={label}>
                      Text
                      <input name={`new.i${j}.text`} maxLength={400} className={input} />
                    </label>
                  </div>
                ))}
              </fieldset>

              <button type="submit" className={primaryButton}>
                Save the info page
              </button>
            </form>
            {infoEdited ? (
              // The saved copy replaces the event file's whole info page, so a
              // newer version in the file does not show until this is cleared.
              <form action={resetInfo} className={`${card} mt-4 space-y-2`}>
                <FormPending label="Resetting" />
                <p className="text-ink">
                  This page shows a copy saved here, not the latest version in the event file.
                </p>
                <button type="submit" className={buttonClass('secondary', 'md')}>
                  Use the event file&apos;s venue info
                </button>
              </form>
            ) : null}
          </Section>
        </>
      ) : null}

      {tab === 'resources' ? (
        <>
          <Section
            id="many"
            title="Upload many at once"
            hint="Posters as pictures, slides as PDFs, up to 8 MB each. Name each file after its session. Everyone with the event code can open them."
          >
            <ManyUploads
              places={{
                sessions: config.days.flatMap((d) =>
                  d.sessions
                    .filter(
                      (x) =>
                        !x.hidden &&
                        x.type !== 'meal' &&
                        x.type !== 'break' &&
                        x.type !== 'logistics',
                    )
                    .map((x) => ({
                      id: x.id,
                      day: d.label,
                      title: x.title,
                      words: config.speakers
                        .filter((p) => x.speakerIds.includes(p.id))
                        .map((p) => p.name)
                        .join(' '),
                      posters: postersOf(x).map((p) => p.label),
                      hasSlides: Boolean(x.slidesUrl),
                    })),
                ),
                resources: resources.map((r) => ({
                  id: r.id,
                  title: r.title,
                  files: r.files.filter((f) => !isPlaceholderUrl(f.url)).map((f) => f.title),
                })),
              }}
            />
          </Section>

          <Section id="upload" title="Upload one file" hint="PDF or image, up to 8 MB.">
            {UPLOAD_MESSAGES[first(params.up)] ? (
              <p
                role="status"
                className={[
                  'mb-3 rounded-lg border p-3 font-semibold text-ink',
                  UPLOAD_MESSAGES[first(params.up)]!.good
                    ? 'border-success bg-success/10'
                    : 'border-warning bg-warning/10',
                ].join(' ')}
              >
                {UPLOAD_MESSAGES[first(params.up)]!.text}
              </p>
            ) : null}
            <form
              action="/api/uploads"
              method="post"
              encType="multipart/form-data"
              className={`${card} space-y-3`}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={label}>
                  File
                  <input
                    name="file"
                    type="file"
                    required
                    accept="application/pdf,image/png,image/jpeg,image/webp"
                    className={`${input} file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1 file:text-ink`}
                  />
                </label>
                <label className={label}>
                  Title
                  <input
                    name="title"
                    maxLength={160}
                    placeholder="Keynote summary"
                    className={input}
                  />
                  <span className="mt-1 block text-xs font-normal text-ink-soft">
                    For a poster, this is its name on the Recap page, such as &ldquo;Group A: Data
                    for all&rdquo;. Leave it empty to show the session title.
                  </span>
                </label>
              </div>
              <label className={label}>
                Add it to
                <select name="for" defaultValue={first(params.for)} className={input}>
                  <option value="">Nowhere yet (keep it, copy its link)</option>
                  <optgroup label="A session's summary poster">
                    {config.days.flatMap((d) =>
                      d.sessions
                        // Meals, breaks and logistics (lunch, free and easy) have no poster.
                        .filter(
                          (x) =>
                            !x.hidden &&
                            x.type !== 'meal' &&
                            x.type !== 'break' &&
                            x.type !== 'logistics',
                        )
                        .map((x) => (
                          <option key={x.id} value={`session:${x.id}`}>
                            {d.label} · {x.title}
                            {x.posterUrl ? ' (replaces its poster)' : ''}
                          </option>
                        )),
                    )}
                  </optgroup>
                  <optgroup label="One more poster for a session (such as one per group)">
                    {config.days.flatMap((d) =>
                      d.sessions
                        .filter(
                          (x) =>
                            !x.hidden &&
                            x.type !== 'meal' &&
                            x.type !== 'break' &&
                            x.type !== 'logistics',
                        )
                        .map((x) => (
                          <option key={x.id} value={`poster:${x.id}`}>
                            {d.label} · {x.title}
                            {postersOf(x).length > 0
                              ? ` (has ${postersOf(x).length}, adds one more)`
                              : ''}
                          </option>
                        )),
                    )}
                  </optgroup>
                  {resources.some((x) => x.files.some((f) => isPlaceholderUrl(f.url))) ? (
                    <optgroup label="Fill a file marked soon">
                      {resources.flatMap((x) =>
                        x.files.flatMap((f, k) =>
                          isPlaceholderUrl(f.url)
                            ? [
                                <option key={`${x.id}-${k}`} value={`file:${x.id}:${k}`}>
                                  {x.title} › {f.title}
                                </option>,
                              ]
                            : [],
                        ),
                      )}
                    </optgroup>
                  ) : null}
                  <optgroup label="A new file under a resource">
                    {resources.map((x) => (
                      <option key={x.id} value={`resource:${x.id}`}>
                        {x.title}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </label>
              <button type="submit" className={primaryButton}>
                Upload
              </button>
            </form>

            {uploads.length > 0 ? (
              <div className={`${card} mt-3 p-0 sm:p-0`}>
                <p className="px-4 pt-3 text-sm font-semibold text-ink-soft">
                  {uploads.length} {uploads.length === 1 ? 'file' : 'files'} ·{' '}
                  {formatBytes(uploads.reduce((n, u) => n + u.sizeBytes, 0))}
                </p>
                <ul className="mt-2 divide-y divide-line border-t border-line">
                  {uploads.map((u) => {
                    const url = uploadUrl(u.id);
                    const usedBy = [
                      ...config.days.flatMap((d) =>
                        d.sessions
                          .filter(
                            (x) => x.posterUrl === url || x.morePosters?.some((p) => p.url === url),
                          )
                          .map((x) => x.title),
                      ),
                      ...resources
                        .filter((x) => x.url === url || x.files.some((f) => f.url === url))
                        .map((x) => x.title),
                    ];
                    return (
                      <li key={u.id} className="flex flex-wrap items-center gap-3 px-4 py-2">
                        <span className="min-w-0 flex-1">
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-primary"
                          >
                            {u.title || u.name}
                          </a>
                          <span className="block text-xs text-ink-soft">
                            {formatBytes(u.sizeBytes)} ·{' '}
                            {usedBy.length > 0
                              ? `On: ${usedBy.join(', ')}`
                              : `Not used yet · link ${url}`}
                          </span>
                        </span>
                        <form action="/api/uploads" method="post" encType="multipart/form-data">
                          <input type="hidden" name="intent" value="remove" />
                          <input type="hidden" name="id" value={u.id} />
                          <button
                            type="submit"
                            aria-label={`Remove ${u.title || u.name}`}
                            className={buttonClass('secondary', 'sm')}
                          >
                            Remove
                          </button>
                        </form>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </Section>

          <Section
            id="resources"
            title="Resources"
            hint="Slides, guides and photos for the Take aways page. A link not filled in yet reads “Coming soon”."
          >
            <form action={saveResources} className="space-y-3">
              <FormPending label="Saving" />
              {[
                ...resources.map((r, j) => ({ ...r, key: `r${j}`, isNew: false })),
                ...[0].map((j) => ({
                  id: '',
                  title: '',
                  url: '',
                  description: '',
                  kind: 'link' as const,
                  files: [] as { title: string; url: string }[],
                  key: `n${j}`,
                  isNew: true,
                })),
              ].map((r) => (
                <fieldset key={r.key} className={`${card} space-y-3`}>
                  <legend className="px-1 font-bold text-ink">
                    {r.isNew ? 'Add a resource' : r.title}
                  </legend>
                  {r.isNew ? null : <input type="hidden" name={`${r.key}.id`} value={r.id} />}
                  <details open={r.isNew} className="group space-y-3">
                    <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary">
                      {r.isNew
                        ? 'New resource'
                        : `Edit · ${r.files.length} ${r.files.length === 1 ? 'file' : 'files'}, ${
                            r.files.filter((f) => !isPlaceholderUrl(f.url)).length
                          } ready`}
                    </summary>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className={label}>
                        Title
                        <input
                          name={`${r.key}.title`}
                          maxLength={160}
                          defaultValue={r.title}
                          className={input}
                        />
                      </label>
                      <label className={label}>
                        Link (https://…, or soon if not ready yet)
                        <input
                          name={`${r.key}.url`}
                          maxLength={600}
                          defaultValue={r.url ? linkForEditor(r.url) : ''}
                          className={input}
                        />
                      </label>
                    </div>
                    <div>
                      <p className={label}>Files one by one (optional)</p>
                      <ul className="mt-1 space-y-2">
                        {[...r.files, { title: '', url: '' }, { title: '', url: '' }].map(
                          (f, k) => (
                            <li key={k} className="grid gap-2 sm:grid-cols-[1fr_2fr]">
                              <input
                                name={`${r.key}.f${k}.title`}
                                maxLength={160}
                                defaultValue={f.title}
                                aria-label={`File ${k + 1} title`}
                                placeholder="Title"
                                className={input}
                              />
                              <input
                                name={`${r.key}.f${k}.url`}
                                maxLength={600}
                                defaultValue={f.url ? linkForEditor(f.url) : ''}
                                aria-label={`File ${k + 1} link`}
                                placeholder="https://… or soon"
                                className={input}
                              />
                            </li>
                          ),
                        )}
                      </ul>
                      <span className="mt-1 block text-xs font-normal text-ink-soft">
                        Empty a row to remove it. Save to get two more empty rows.
                      </span>
                    </div>
                    <label className={label}>
                      Description
                      <input
                        name={`${r.key}.description`}
                        maxLength={400}
                        defaultValue={r.description}
                        className={input}
                      />
                    </label>
                    <div className="flex flex-wrap items-center gap-4">
                      <label className={label}>
                        Type
                        <select name={`${r.key}.kind`} defaultValue={r.kind} className={input}>
                          <option value="link">Link</option>
                          <option value="file">File to download</option>
                        </select>
                      </label>
                      {r.isNew ? null : (
                        <label className="flex min-h-11 items-center gap-2 text-sm text-ink">
                          <input type="checkbox" name={`${r.key}.remove`} className="size-5" />
                          Remove
                        </label>
                      )}
                    </div>
                  </details>
                </fieldset>
              ))}
              <button type="submit" className={primaryButton}>
                Save the resources
              </button>
            </form>
          </Section>
        </>
      ) : null}

      {tab === 'departments' ? (
        <>
          <Section
            id="departments"
            title="Department short names"
            hint="One per line, like Corporate & Engineering Services = CORES. Add (division) after the short name of the division over the departments (D&I): it is left out of the department count and leaderboard. Used on the big screen, phones, name tags and reports."
          >
            <form action={saveDepartments} className={`${card} space-y-3`}>
              <FormPending label="Saving" />
              <label className={label}>
                Departments
                <textarea
                  name="departments"
                  rows={Math.min(20, Math.max(5, departments.length + 2))}
                  defaultValue={departments
                    .map((d) => `${d.name} = ${d.short}${d.division ? ' (division)' : ''}`)
                    .join('\n')}
                  className={`${input} font-mono text-sm`}
                />
              </label>
              <button type="submit" className={primaryButton}>
                Save the department names
              </button>
            </form>
          </Section>
        </>
      ) : null}

      <Section id="reset" title="Reset" hint="Drops every change made on Agenda and Event info.">
        <form action={resetContent} className={`${card} space-y-3`}>
          <FormPending label="Resetting" />
          <p className="text-ink">
            {edited
              ? 'There are saved changes on top of the event file.'
              : 'Nothing has been changed yet: this is the event file as it is.'}
          </p>
          <label className="flex min-h-11 items-center gap-3 text-ink">
            <input type="checkbox" name="confirm" value="yes" className="size-5" />
            Yes, throw away all my changes
          </label>
          <button type="submit" className={buttonClass('secondary', 'lg')}>
            Reset everything
          </button>
        </form>
      </Section>
    </div>
  );
}
