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
import { folderPhotos } from '@/modules/photos/logic';
import { SavePhotosToFolder } from '@/modules/photos/components/SavePhotosToFolder';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Reports' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : null);

const SHEETS = [
  ['Summary', 'The headline numbers on one page'],
  ['Attendance', 'Who arrived, when and how'],
  ['Attendance by department', 'Guests per department, per day'],
  ['Feedback', 'Every answer, with names'],
  ['Feedback by session', 'Answers and stars per session'],
  ['Best session votes', 'From the final event form'],
  ['Lucky draw', 'Every winner, in draw order'],
  ['Questions, Poll results', 'From the portal, if backup mode was used'],
  ['Comments', 'Every session and photo comment, with its likes'],
  ['In numbers, Activity per hour', 'Per day, and how busy each hour was'],
  ['Points', 'Everyone with points now, and what earned them'],
  ['Final standings', 'The leaderboard at the closing'],
  ['Photos, Photo comments', 'Most liked first, with the file names'],
  ['Slido sheets', 'Polls and questions, once uploaded'],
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
  const highlights = slidoHighlights(imports);
  const message = slidoMessage(one(params.slido), one(params.kept), one(params.skipped));

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Reports" />

      <div className="grid gap-3 lg:grid-cols-2 [&>*]:min-w-0">
        <section className={cardClass('p-5')}>
          <h2 className="text-lg font-bold text-ink">Excel report and summary</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Everything in one file, or a summary to print.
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
            It holds names: keep it inside the secretariat.
          </p>
          {over ? null : (
            <p className="mt-3 text-sm text-ink-soft">
              <span className="font-semibold text-ink">End of day backup:</span> download both at
              the end of each event day.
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
            <Link
              href="/admin/photos?status=approved"
              className="mt-2 inline-block text-sm font-semibold text-primary"
            >
              Zip files, or one day only
            </Link>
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
          Export the results from Slido as Excel and upload them here. A new upload replaces the
          last.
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
          Only poll and question sheets are kept. Email lists are left out.
        </p>
      </FoldCard>
    </div>
  );
}
