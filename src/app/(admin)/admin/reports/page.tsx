import type { Metadata } from 'next';
import Link from 'next/link';

import { getData } from '@/data';
import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { slidoMessage } from '@/modules/reports/messages';
import { localDateTime } from '@/modules/reports/logic';
import { slidoHighlights } from '@/modules/reports/slido';
import { buttonClass, cardClass, fileClass } from '@/components/ui/classes';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { FoldCard } from '@/components/admin/FoldCard';
import { eventIsOver } from '@/lib/event-over';
import { DownloadAllParts } from '@/modules/photos/components/DownloadAllParts';
import { folderPhotos, PHOTOS_PER_ZIP, zipParts } from '@/modules/photos/logic';
import { SavePhotosToFolder } from '@/modules/photos/components/SavePhotosToFolder';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Reports' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : null);

const SHEETS = [
  ['Summary', 'The headline numbers on one page'],
  ['Attendance', 'Everyone on the list, with the time they arrived each day and how'],
  ['Attendance by department', 'Guests per department, per day'],
  ['Feedback', 'Every answer. Names only where the form allowed one and the person gave it'],
  ['Feedback by session', 'Answers, average stars and the spread of stars per session'],
  ['Best session votes', 'From the final event form'],
  ['Lucky draw', 'Every winner, in draw order, once the draw has been used'],
  ['Questions, Poll results', "From the portal's own Q&A and polls, if backup mode was used"],
  ['Comments', 'Every session and photo comment, with its likes'],
  ['In numbers, Activity per hour', 'The summit in numbers per day, and how busy each hour was'],
  ['Points', 'Everyone with points now, and what earned them'],
  ['Final standings', 'The leaderboard as saved at the closing freeze'],
  [
    'Photos, Photo comments',
    'Most liked first. The file name (photo-012.jpg) is the same in the photos zip',
  ],
  ['Slido sheets', 'The polls and questions from the Slido export, once uploaded'],
] as const;

export default async function ReportsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin('/admin/reports');
  const params = await searchParams;
  const over = eventIsOver();

  const config = getEventConfig();
  const [imports, approved] = await Promise.all([
    getData().imports.list('slido'),
    config.features.photoWall ? getData().photos.list('approved') : Promise.resolve([]),
  ]);
  const approvedPhotos = approved.length;
  const photoParts = zipParts(approvedPhotos);
  const highlights = slidoHighlights(imports);
  const message = slidoMessage(one(params.slido), one(params.kept), one(params.skipped));

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Reports">
        The whole event in one Excel file, plus a summary to print. Always up to date.
      </AdminPageHeader>

      <div className="grid gap-3 lg:grid-cols-2 [&>*]:min-w-0">
        <section className={cardClass('p-5')}>
          <h2 className="text-lg font-bold text-ink">Excel report and summary</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Everything in one Excel file, and a summary to print or save as PDF.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {/* A plain link: the browser downloads the file, no JavaScript needed. */}
            <a href="/api/reports/excel" className={buttonClass('primary', 'md')}>
              Download Excel
            </a>
            <Link href="/admin/reports/summary" className={buttonClass('secondary', 'md')}>
              Summary for PDF
            </Link>
          </div>
          <p className="mt-3 text-sm text-ink-soft">
            It holds names, so keep it on approved storage and do not forward it outside the
            secretariat.
          </p>
          {over ? null : (
            <p className="mt-3 text-sm text-ink-soft">
              <span className="font-semibold text-ink">End of day backup:</span> download the Excel
              file and the photos at the end of each event day, and keep a copy outside the portal.
            </p>
          )}
        </section>
        {config.features.photoWall && approvedPhotos > 0 ? (
          <section className={cardClass('p-5')}>
            <h2 className="text-lg font-bold text-ink">Photos ({approvedPhotos})</h2>
            <p className="mt-1 text-sm text-ink-soft">Every approved photo, in full size.</p>
            <SavePhotosToFolder
              photos={folderPhotos(approved, (at) => localDateTime(at, config.event.timezone))}
            />
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-semibold text-primary">
                Other ways: zip files (any browser)
              </summary>
              {photoParts.length > 0 ? (
                <>
                  {/* One big zip of every photo is often cut off on the way, so it comes
                    in small parts, saved one after another (with retries). */}
                  <p className="mt-1 text-sm text-ink-soft">
                    In {photoParts.length} small zips of {PHOTOS_PER_ZIP} photos, so a slow
                    connection cannot cut it off.
                  </p>
                  <DownloadAllParts
                    parts={photoParts.map((p) => ({
                      href: `/api/photos/zip?part=${p.part}`,
                      name: `photos-part-${p.part}.zip`,
                    }))}
                  />
                </>
              ) : (
                // A download, not a page: it has to be a plain link.
                // eslint-disable-next-line @next/next/no-html-link-for-pages
                <a href="/api/photos/zip" className={`mt-2 ${buttonClass('secondary', 'md')}`}>
                  Download approved photos
                </a>
              )}
            </details>
            <p className="mt-2 text-sm text-ink-soft">
              One day only, or one part at a time:{' '}
              <Link href="/admin/photos?status=approved" className="font-semibold text-primary">
                Photo wall page
              </Link>
              .
            </p>
          </section>
        ) : null}
      </div>

      <FoldCard title="What is in the Excel file" note={`${SHEETS.length} kinds of sheet`}>
        <ul className="-my-2 divide-y divide-line">
          {SHEETS.map(([name, what]) => (
            <li key={name} className="grid gap-x-4 gap-y-0.5 py-2 sm:grid-cols-[16rem_1fr]">
              <span className="font-semibold text-ink">{name}</span>
              <span className="text-sm text-ink-soft">{what}</span>
            </li>
          ))}
        </ul>
      </FoldCard>

      <FoldCard
        title="Slido results"
        note={
          imports[0]
            ? `In the report: ${imports[0].fileName}`
            : 'Add the polls and questions from Slido to the report'
        }
        open={!over || message !== null}
      >
        <p className="text-sm text-ink">
          After the event, export the results from Slido as Excel and upload the file here. Its
          polls and questions are added to the report. Uploading again replaces the earlier file.
        </p>

        {message ? (
          <p
            role="status"
            className={[
              'mt-3 rounded-lg border p-3 text-sm font-semibold',
              message.tone === 'ok' ? 'border-success text-success' : 'border-warning text-warning',
            ].join(' ')}
          >
            {message.text}
          </p>
        ) : null}

        {imports.length > 0 ? (
          <div className="mt-3 rounded-lg bg-muted p-3 text-sm">
            <p className="font-semibold text-ink">
              In the report: {imports[0]?.fileName}, uploaded{' '}
              {localDateTime(imports[0]?.importedAt ?? '', config.event.timezone)} by{' '}
              <span className="font-mono">{imports[0]?.byOperator}</span>
            </p>
            <ul className="mt-1 text-ink-soft">
              {imports.map((sheet) => (
                <li key={sheet.id}>
                  {sheet.name}: {sheet.rows.length} rows of {sheet.kind}
                </li>
              ))}
            </ul>
            {highlights.topQuestions.length > 0 ? (
              <p className="mt-2 text-ink-soft">
                Most liked question: &ldquo;{highlights.topQuestions[0]?.text}&rdquo; (
                {highlights.topQuestions[0]?.likes})
              </p>
            ) : null}
          </div>
        ) : null}

        <form
          method="post"
          action="/api/reports/slido"
          encType="multipart/form-data"
          className="mt-3 space-y-2"
        >
          <label className="block text-sm font-semibold text-ink">
            Slido Excel export (.xlsx, up to 5 MB)
            <input
              type="file"
              name="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              required
              className={fileClass('mt-1 block w-full')}
            />
          </label>
          <button type="submit" className={buttonClass('primary', 'md')}>
            Upload
          </button>
        </form>

        {imports.length > 0 ? (
          <form method="post" action="/api/reports/slido" className="mt-3">
            <input type="hidden" name="intent" value="clear" />
            <button type="submit" className={buttonClass('secondary', 'sm')}>
              Remove the Slido results
            </button>
          </form>
        ) : null}

        <p className="mt-3 text-sm text-ink-soft">
          Only poll and question sheets are kept. Anything else in the file, such as a participant
          list with email addresses, is left out and never stored.
        </p>
      </FoldCard>
    </div>
  );
}
