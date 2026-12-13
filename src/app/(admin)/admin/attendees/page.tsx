import type { Metadata } from 'next';
import { getEventConfig } from '@/lib/config';
import { shortDepartment } from '@/lib/departments';

import { getData } from '@/data';
import { requireAdmin } from '@/lib/admin-guard';
import { FormPending } from '@/components/FormPending';
import Link from 'next/link';
import { addAttendee, saveSecretariatList, setAskNameFirst } from '@/modules/attendees/actions';
import { ASK_FIRST_KEY } from '@/modules/identity/logic';
import { readSecretariatList } from '@/modules/attendees/secretariat';
import { AttendeeTable, type AttendeeRow } from '@/modules/attendees/components/AttendeeTable';
import { buttonClass, capsLabelClass, cardClass, fieldClass } from '@/components/ui/classes';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Attendees' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '');

const MESSAGES: Record<string, { text: string; good: boolean }> = {
  'no-file': { text: 'Choose a file first.', good: false },
  'too-big': { text: 'That file is over 2 MB. Is it the right one?', good: false },
  'wrong-type': { text: 'Upload an Excel (.xlsx) or CSV file.', good: false },
  unreadable: {
    text: 'That Excel file could not be read. Save it again as .xlsx, or as CSV.',
    good: false,
  },
  nothing: { text: 'Nobody could be read from that file.', good: false },
  'too-many': { text: 'Too many uploads. Wait a few minutes.', good: false },
  'not-confirmed': { text: 'Tick the box to confirm, then press Remove everyone.', good: false },
  'add-name': { text: 'Type the full name (at least three letters).', good: false },
  'add-error': { text: 'Could not add them. Try again.', good: false },
  'has-check-ins': {
    text: 'Not removed: people have already checked in. Fix individual rows by uploading a corrected list instead.',
    good: false,
  },
};

/**
 * The participant list: upload it, see who is on it, start again if the
 * wrong file went up. Uploading again updates people by staff number, so a
 * corrected list never duplicates anyone and check ins survive.
 */
export default async function AttendeesPage({ searchParams }: { searchParams: SearchParams }) {
  const config = getEventConfig();
  await requireAdmin('/admin/attendees');
  const params = await searchParams;
  const secretariatList = await readSecretariatList();
  const askFirst =
    config.features.askNameFirst && (await getData().settings.get(ASK_FIRST_KEY)) !== 'off';
  const result = one(params.result);
  const everyone = await getData().attendees.list();
  const rows: AttendeeRow[] = everyone.map((p) => ({
    id: p.id,
    no: p.no,
    name: p.name,
    staffNo: p.staffNo,
    title: p.title,
    department: shortDepartment(config, p.department),
    departmentFull: p.department,
    remark: p.remark,
    isSecretariat: p.isSecretariat,
  }));
  const secretariat = everyone.filter((p) => p.isSecretariat).length;
  const departments = new Set(everyone.filter((p) => !p.isSecretariat).map((p) => p.department));
  const withEmail = everyone.filter((p) => p.email).length;

  const problems = one(params.problems)
    .split(' | ')
    .filter((p) => p.length > 0);
  const takenBy = result === 'add-taken' ? everyone.find((p) => p.id === one(params.who)) : null;
  const message =
    result === 'added'
      ? { text: `Added ${one(params.name)} to the list.`, good: true }
      : takenBy
        ? {
            text: `That staff number is already ${takenBy.name}. Nobody was added.`,
            good: false,
            href: `/admin/attendees/${takenBy.id}`,
          }
        : result === 'imported'
          ? {
              text: `Uploaded: ${one(params.created)} added, ${one(params.updated)} updated, ${one(params.unchanged)} unchanged${
                one(params.skipped) !== '0' ? `, ${one(params.skipped)} rows skipped` : ''
              }.`,
              good: true,
            }
          : result === 'cleared'
            ? {
                text: `Removed all ${one(params.removed)} people. Upload the right list.`,
                good: true,
              }
            : MESSAGES[result];

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Attendees">
        Upload the list from Excel or CSV, download it, add someone by hand, or tap a name to edit
        it. Uploading again updates people by staff number.
      </AdminPageHeader>

      {message ? (
        <div
          role={message.good ? 'status' : 'alert'}
          className={`rounded-xl border p-4 text-ink ${
            message.good ? 'border-success bg-success/10' : 'border-warning bg-warning/10'
          }`}
        >
          <p className="font-semibold">
            {message.text}
            {'href' in message && message.href ? (
              <>
                {' '}
                <Link href={message.href} className="text-primary">
                  Open their details
                </Link>
              </>
            ) : null}
          </p>
          {problems.length > 0 ? (
            <ul className="mt-2 list-disc pl-5 text-sm">
              {problems.map((p) => (
                <li key={p}>Line {p}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-4" aria-label="Totals">
        {[
          ['People', everyone.length],
          ['Participants', everyone.length - secretariat],
          ['Secretariat', secretariat],
          ['Departments', departments.size],
        ].map(([label, value]) => (
          <div key={label} className={cardClass()}>
            <p className={capsLabelClass('text-ink-soft')}>{label}</p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-ink">{value}</p>
          </div>
        ))}
      </section>

      {config.features.askNameFirst ? (
        <section className={cardClass('flex flex-wrap items-center gap-3')}>
          <div className="min-w-0 grow basis-60">
            <h2 className="font-bold text-ink">Ask new phones for a staff number</h2>
            <p className="text-sm text-ink-soft">
              {askFirst
                ? 'On: a new phone types its staff number first.'
                : 'Off: phones go straight in. People can sign in later on My points.'}
            </p>
          </div>
          <form action={setAskNameFirst}>
            <input type="hidden" name="mode" value={askFirst ? 'off' : 'on'} />
            <button type="submit" className={buttonClass('secondary', 'md')}>
              {askFirst ? 'Turn it off' : 'Turn it on'}
            </button>
          </form>
        </section>
      ) : null}

      <section className={cardClass()}>
        <h2 className="font-bold text-ink">Upload the list</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Needs <strong>Staff No</strong> and <strong>Name</strong> columns; Role, Dept, Remarks and
          Email are used if there. An Email column makes business card check in instant.
        </p>
        <form
          action="/api/attendees/import"
          method="post"
          encType="multipart/form-data"
          className="mt-3 flex flex-wrap items-center gap-3"
        >
          <label htmlFor="list-file" className="sr-only">
            Participant list file
          </label>
          <input
            id="list-file"
            name="file"
            type="file"
            required
            accept=".xlsx,.csv"
            className="min-h-11 max-w-full text-sm text-ink file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-lg file:border file:border-line file:bg-canvas file:px-4 file:font-semibold file:text-ink hover:file:border-primary"
          />
          <button type="submit" className={buttonClass('primary', 'lg')}>
            Upload
          </button>
        </form>
      </section>

      <section className={cardClass('flex flex-wrap items-center justify-between gap-3')}>
        <div className="min-w-0">
          <h2 className="font-bold text-ink">Download the list</h2>
          <p className="mt-1 text-sm text-ink-soft">
            An Excel file with the same columns as the upload. Correct it in Excel and upload it
            again: people are matched by staff number, never added twice.
          </p>
        </div>
        <a
          href="/api/attendees/export"
          download
          className={buttonClass('secondary', 'md', 'shrink-0')}
        >
          Download Excel
        </a>
      </section>

      <details id="add" className={cardClass('scroll-mt-24 p-0')}>
        <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-5 font-bold text-ink">
          Add a person
          <span className="font-normal text-ink-soft">(someone missing from the list)</span>
        </summary>
        <form action={addAttendee} className="grid gap-3 border-t border-line p-5 sm:grid-cols-2">
          <FormPending label="Adding" />
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink sm:col-span-2">
            Full name
            <input name="name" required minLength={3} maxLength={120} className={fieldClass()} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
            Staff number
            <span className="font-normal text-ink-soft">Leave empty if you do not know it</span>
            <input name="staffNo" maxLength={40} autoComplete="off" className={fieldClass()} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
            Work email
            <span className="font-normal text-ink-soft">For business card check in</span>
            <input name="email" type="email" maxLength={200} className={fieldClass()} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
            Title
            <input name="title" maxLength={120} className={fieldClass()} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
            Department
            <input
              name="department"
              maxLength={120}
              list="department-options"
              className={fieldClass()}
            />
            <datalist id="department-options">
              {[...new Set(everyone.map((p) => p.department).filter(Boolean))].sort().map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink sm:col-span-2">
            Remark
            <input name="remark" maxLength={120} className={fieldClass()} />
          </label>
          <label className="flex min-h-11 items-center gap-3 text-ink sm:col-span-2">
            <input type="checkbox" name="secretariat" className="size-5" />
            Secretariat (left out of the lucky draw and the leaderboard)
          </label>
          <div className="sm:col-span-2">
            <button type="submit" className={buttonClass('primary', 'md')}>
              Add to the list
            </button>
          </div>
        </form>
      </details>

      <section aria-labelledby="who">
        <h2 id="who" className="font-bold text-ink">
          On the list
        </h2>
        {params.removed === '1' ? (
          <p role="status" className="mt-1 font-semibold text-ink">
            Removed from the list.
          </p>
        ) : null}
        {params.edited === '1' ? (
          <p role="status" className="mt-1 font-semibold text-ink">
            Saved. The changes show everywhere now.
          </p>
        ) : null}
        <p className="mt-1 text-sm text-ink-soft">
          {withEmail} of {everyone.length} have an email for business card check in.
        </p>

        {everyone.length === 0 ? (
          <p className={cardClass('mt-3 text-ink-soft')}>
            Nobody yet. Upload the participant list above.
          </p>
        ) : (
          <div className="mt-3">
            <AttendeeTable rows={rows} />
          </div>
        )}
      </section>

      <details
        id="secretariat"
        className={cardClass('scroll-mt-24')}
        open={params.secretariat === 'saved'}
      >
        <summary className="cursor-pointer text-lg font-bold text-ink">
          The secretariat ({secretariat} marked)
        </summary>
        <p className="mt-1 text-sm text-ink-soft">
          Left out of the Who&apos;s Here count on Home; they still earn points and show on the
          leaderboard. Anyone with Secretariat in their department, role or remark is found by
          itself; paste a staff number here only for someone missed.
        </p>
        {params.secretariat === 'saved' ? (
          <p role="status" className="mt-2 font-semibold text-ink">
            Saved. The secretariat are marked.
          </p>
        ) : null}
        <form action={saveSecretariatList} className="mt-3 space-y-3">
          <FormPending label="Saving" />
          <label className="block text-sm font-semibold text-ink">
            Staff numbers of the secretariat
            <textarea
              name="staffNos"
              rows={4}
              defaultValue={secretariatList.join('\n')}
              placeholder={'One per line, for example\nD10001\nD10002'}
              className={fieldClass('mt-1 block w-full py-2 font-mono')}
            />
          </label>
          <button type="submit" className={buttonClass('primary', 'md')}>
            Save the secretariat list
          </button>
        </form>
      </details>

      {everyone.length > 0 ? (
        <details className={cardClass()}>
          <summary className="cursor-pointer font-semibold text-ink">
            Uploaded the wrong file? Remove everyone
          </summary>
          <form
            action="/api/attendees/import"
            method="post"
            encType="multipart/form-data"
            className="mt-3 space-y-3"
          >
            <input type="hidden" name="intent" value="clear" />
            <p className="text-sm text-ink-soft">
              Removes all {everyone.length} people. Only works before anyone has checked in, so it
              cannot wipe the event day.
            </p>
            <label className="flex items-center gap-2 text-ink">
              <input type="checkbox" name="confirm" value="yes" className="size-5" />
              Yes, remove everyone
            </label>
            <button
              type="submit"
              className="min-h-11 rounded-lg border border-warning px-4 font-semibold text-ink"
            >
              Remove everyone
            </button>
          </form>
        </details>
      ) : null}
    </div>
  );
}
