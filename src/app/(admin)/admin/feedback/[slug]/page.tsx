import { BackLink } from '@/components/BackLink';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { getData } from '@/data';
import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import {
  findFeedbackForm,
  formatAverage,
  formIdFromSlug,
  ratingBarWidths,
  tallyBestSessions,
  EVENT_RATINGS,
  EVENT_RECOMMEND,
  EVENT_TEXTS,
  SETTING_KEYS,
} from '@/modules/feedback/logic';
import { readFormSettings } from '@/modules/feedback/settings';
import { buttonClass, cardClass } from '@/components/ui/classes';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const PHOTO_MESSAGES: Record<string, string> = {
  ok: 'Photo saved. It shows on the thank-you screen now.',
  removed: 'Photo removed.',
  'no-file': 'Choose a photo first.',
  'too-big': 'That photo is too big. Keep it under 8 MB.',
  'wrong-type': 'That is not a photo. Use a JPG, PNG or WebP.',
  full: 'The file store is full. Remove an old file on Event info first.',
  'too-many': 'Too many uploads in a short time. Wait a few minutes.',
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const form = findFeedbackForm(getEventConfig(), formIdFromSlug(slug));
  return { title: form ? `Feedback: ${form.title}` : 'Feedback' };
}

/** "14:32 on Tue 15 Dec", in the event's own time zone. */
function when(iso: string, timezone: string): string {
  const parsed = new Date(iso);
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(parsed);
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
    .formatToParts(parsed)
    .map((part) => (part.type === 'literal' ? part.value.replace(/,/g, '') : part.value))
    .join('');
  return `${time} on ${date}`;
}

export default async function FeedbackDetailPage({ params, searchParams }: PageProps) {
  await requireAdmin('/admin/feedback');

  const { slug } = await params;
  const config = getEventConfig();
  const form = findFeedbackForm(config, formIdFromSlug(slug));
  if (!form) notFound();

  const data = getData();
  const [entries, summary, settings, thanksPhoto, query] = await Promise.all([
    data.feedback.listByForm(form.id),
    data.feedback.summary(form.id),
    readFormSettings(form.id),
    data.settings.get(SETTING_KEYS.thanksPhoto),
    searchParams,
  ]);
  const photoState = typeof query.photo === 'string' ? query.photo : null;

  const widths = ratingBarWidths(summary.ratingCounts);
  const sessionTitles = new Map(
    config.days.flatMap((day) => day.sessions.map((session) => [session.id, session.title])),
  );
  const best = form.kind === 'event' ? tallyBestSessions(entries) : [];
  const newestFirst = [...entries].reverse();

  return (
    <div className="space-y-5">
      <nav>
        <BackLink href="/admin/feedback">All feedback</BackLink>
      </nav>

      <AdminPageHeader title={form.title}>
        <p>{form.context}</p>
        <p className="mt-1">
          Every answer carries the name the person signed in with
          {settings.open ? '' : ', closed to new answers'}
        </p>
      </AdminPageHeader>

      <section className={cardClass()}>
        <p className="text-4xl font-bold tabular-nums leading-none text-ink">{summary.responses}</p>
        <p className="mt-1 text-ink-soft">
          {summary.responses === 1 ? 'answer' : 'answers'}, averaging{' '}
          {formatAverage(summary.averageRating)}
        </p>

        <ul className="mt-4 space-y-1.5">
          {([5, 4, 3, 2, 1] as const).map((star) => (
            <li key={star} className="flex items-center gap-2">
              <span className="w-12 shrink-0 text-sm tabular-nums text-ink-soft">
                {star} star{star === 1 ? '' : 's'}
              </span>
              <span className="h-3 flex-1 overflow-hidden rounded-full bg-muted">
                <span
                  className="block h-full rounded-full bg-primary"
                  style={{ width: `${widths[star]}%` }}
                />
              </span>
              <span className="w-8 shrink-0 text-right text-sm tabular-nums text-ink">
                {summary.ratingCounts[star]}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {form.kind === 'event' && entries.length > 0 ? (
        <section className={cardClass()}>
          <h2 className="text-lg font-bold text-ink">The extra questions</h2>
          <ul className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {EVENT_RATINGS.map((q) => {
              const values = entries
                .map((e) => Number(e.answers[q.key]))
                .filter((n) => Number.isFinite(n) && n > 0);
              const avg = values.length
                ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1)
                : null;
              return (
                <li key={q.key} className="flex justify-between gap-3 text-ink">
                  <span>{q.label}</span>
                  <span className="shrink-0 font-bold tabular-nums">
                    {avg ?? 'no answers'}
                    {avg ? (
                      <span className="font-normal text-ink-soft"> ({values.length})</span>
                    ) : null}
                  </span>
                </li>
              );
            })}
            {entries.some((e) => e.answers.recommend) ? (
              <li className="flex justify-between gap-3 text-ink sm:col-span-2">
                <span>Would recommend (earlier form)</span>
                <span className="shrink-0 font-bold">
                  {EVENT_RECOMMEND.map(
                    (r) =>
                      `${r.label.split(',')[0]} ${entries.filter((e) => e.answers.recommend === r.value).length}`,
                  ).join(' · ')}
                </span>
              </li>
            ) : null}
            <li className="flex justify-between gap-3 text-ink sm:col-span-2">
              <span>Day liked most</span>
              <span className="shrink-0 font-bold">
                {config.days
                  .map(
                    (d) =>
                      `${d.label} ${entries.filter((e) => e.answers.bestDay === d.label).length}`,
                  )
                  .join(' · ')}
              </span>
            </li>
          </ul>
        </section>
      ) : null}

      {best.length > 0 ? (
        <section>
          <h2 className="mb-2 text-lg font-bold text-ink">Most useful session</h2>
          <ul className="space-y-1">
            {best.map((row) => (
              <li
                key={row.sessionId}
                className="flex items-baseline justify-between gap-3 rounded border border-line bg-surface px-3 py-2"
              >
                <span className="text-ink">
                  {sessionTitles.get(row.sessionId) ?? row.sessionId}
                </span>
                <span className="shrink-0 font-bold tabular-nums text-ink">{row.votes}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {form.kind === 'event' ? (
        <section id="thanks-photo" className={cardClass('space-y-3')}>
          <h2 className="text-lg font-bold text-ink">Thank-you photo</h2>
          <p className="text-ink-soft">
            After sending this form, people see a thank-you message. Add a photo of the Secretariat
            team and it shows under the message.
          </p>
          {photoState && PHOTO_MESSAGES[photoState] ? (
            <p role="status" className="rounded-lg border border-line bg-muted p-3 text-ink">
              {PHOTO_MESSAGES[photoState]}
            </p>
          ) : null}
          {thanksPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element -- an uploaded file, served as is
            <img
              src={thanksPhoto}
              alt="The Secretariat team photo on the thank-you screen"
              className="max-h-64 w-auto rounded-lg border border-line"
            />
          ) : null}
          <form
            action="/api/uploads"
            method="post"
            encType="multipart/form-data"
            className="flex flex-wrap items-end gap-3"
          >
            <input type="hidden" name="for" value="thanks:event" />
            <label className="block text-ink">
              <span className="block font-semibold">
                {thanksPhoto ? 'Replace the photo' : 'Team photo'}
              </span>
              <input
                type="file"
                name="file"
                accept="image/jpeg,image/png,image/webp"
                required
                className="mt-1 block max-w-full text-sm"
              />
            </label>
            <button type="submit" className={buttonClass('primary', 'md')}>
              Upload
            </button>
          </form>
          {thanksPhoto ? (
            <form action="/api/uploads" method="post" encType="multipart/form-data">
              <input type="hidden" name="for" value="thanks:event" />
              <input type="hidden" name="intent" value="remove" />
              <button type="submit" className={buttonClass('secondary', 'sm')}>
                Remove the photo
              </button>
            </form>
          ) : null}
          <p className="text-sm text-ink-soft">
            <Link href="/feedback/event?state=thanks" className="underline">
              See the thank-you screen
            </Link>
          </p>
        </section>
      ) : null}

      <section>
        <h2 className="mb-2 text-lg font-bold text-ink">What people wrote</h2>

        {newestFirst.length === 0 ? (
          <p className={cardClass('text-ink-soft')}>No answers yet.</p>
        ) : (
          <ul className="space-y-2">
            {newestFirst.map((entry) => {
              const hasText = EVENT_TEXTS.some((q) => entry.answers[q.key]);
              return (
                <li key={entry.id} className={cardClass('p-3')}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-bold text-ink">
                      {entry.rating !== null ? `${entry.rating} / 5` : 'No rating'}
                      {entry.displayName ? (
                        <span className="ml-2 font-normal text-ink-soft">{entry.displayName}</span>
                      ) : (
                        <span className="ml-2 font-normal italic text-ink-soft">Unknown</span>
                      )}
                    </span>
                    <span className="shrink-0 text-xs text-ink-soft">
                      {when(entry.at, config.event.timezone)}
                    </span>
                  </div>

                  {EVENT_TEXTS.map((q) =>
                    entry.answers[q.key] ? (
                      <p key={q.key} className="mt-1 whitespace-pre-line text-ink">
                        <span className="font-semibold">{q.label} </span>
                        {entry.answers[q.key]}
                      </p>
                    ) : null,
                  )}

                  {!hasText ? (
                    <p className="mt-1 text-sm italic text-ink-soft">Rating only, no comment.</p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
