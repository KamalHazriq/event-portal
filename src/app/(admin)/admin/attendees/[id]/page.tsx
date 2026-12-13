import { BackLink } from '@/components/BackLink';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { FormPending } from '@/components/FormPending';
import { getData } from '@/data';
import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { removeAttendee, saveAttendee } from '@/modules/attendees/actions';
import { buttonClass, cardClass } from '@/components/ui/classes';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Edit a person' };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const input =
  'mt-1 block min-h-11 w-full rounded-lg border border-line bg-canvas px-3 text-ink focus:border-primary';

/** Corrects one person on the list: a missing role, a typo, a department. */
export default async function EditAttendeePage({ params, searchParams }: Props) {
  const { id } = await params;
  await requireAdmin(`/admin/attendees/${id}`);
  const query = await searchParams;
  const person = await getData().attendees.get(id.slice(0, 64));
  if (!person) notFound();
  const config = getEventConfig();

  return (
    <div className="max-w-2xl space-y-5">
      <BackLink href="/admin/attendees#who">Attendees</BackLink>
      <AdminPageHeader title={person.name}>
        Staff number <span className="font-mono text-ink">{person.staffNo}</span>. Changes here show
        everywhere at once; their check ins and points stay. Uploading the master list again
        overwrites them, so fix the Excel too.
      </AdminPageHeader>
      {query.error === 'staff-taken' ? (
        <p role="alert" className="font-semibold text-warning">
          That staff number is already someone else&rsquo;s.{' '}
          {typeof query.who === 'string' ? (
            <a href={`/admin/attendees/${query.who.slice(0, 64)}`} className="underline">
              Open their details
            </a>
          ) : null}
        </p>
      ) : null}
      {query.error === 'name' ? (
        <p role="alert" className="font-semibold text-warning">
          The name cannot be empty.
        </p>
      ) : null}
      <form action={saveAttendee} className={cardClass('space-y-4')}>
        <FormPending label="Saving" />
        <input type="hidden" name="id" value={person.id} />
        <label className="block text-sm font-semibold text-ink">
          Name
          <input name="name" required defaultValue={person.name} className={input} />
        </label>
        <label className="block text-sm font-semibold text-ink">
          Staff number
          <input
            name="staffNo"
            required
            defaultValue={person.staffNo}
            autoCapitalize="characters"
            className={`${input} font-mono`}
          />
        </label>
        <label className="block text-sm font-semibold text-ink">
          Role
          <input
            name="title"
            defaultValue={person.title}
            placeholder="For example Lead, Head, Technical Expert"
            className={input}
          />
        </label>
        <label className="block text-sm font-semibold text-ink">
          Department
          <input
            name="department"
            defaultValue={person.department}
            list="departments"
            className={input}
          />
          <datalist id="departments">
            {config.departments.map((d) => (
              <option key={d.short} value={d.name}>
                {d.short}
              </option>
            ))}
          </datalist>
        </label>
        <label className="block text-sm font-semibold text-ink">
          Email (for business card check in)
          <input name="email" type="email" defaultValue={person.email} className={input} />
        </label>
        <label className="block text-sm font-semibold text-ink">
          Remarks
          <input name="remark" defaultValue={person.remark} className={input} />
        </label>
        <label className="flex min-h-11 items-center gap-3 text-ink">
          <input
            type="checkbox"
            name="secretariat"
            defaultChecked={person.isSecretariat}
            className="size-5"
          />
          Secretariat (left out of the Who&apos;s Here count)
        </label>
        <p className="-mt-2 text-sm text-ink-soft">
          The secretariat still earn points and show on the leaderboard. Untick it to count them as
          a participant on Home. It stays that way when the list is uploaded again.
        </p>
        <button type="submit" className={buttonClass('primary', 'lg')}>
          Save
        </button>
      </form>

      <section aria-labelledby="remove" className={cardClass('space-y-3 border-danger/40')}>
        <h2 id="remove" className="font-bold text-ink">
          Remove from the list
        </h2>
        <p className="text-sm text-ink-soft">
          For someone who is not coming. Their check ins, phone link and any lucky draw win are
          deleted; feedback they gave stays, without their name. This cannot be undone. Take them
          off the Excel too, or the next upload adds them back.
        </p>
        {query.error === 'confirm' ? (
          <p role="alert" className="font-semibold text-warning">
            Tick the box first to confirm.
          </p>
        ) : null}
        <form action={removeAttendee} className="space-y-3">
          <FormPending label="Removing" />
          <input type="hidden" name="id" value={person.id} />
          <label className="flex min-h-11 items-center gap-3 text-ink">
            <input type="checkbox" name="confirm" className="size-5" />
            Yes, remove {person.name}
          </label>
          <button type="submit" className={buttonClass('danger', 'md')}>
            Remove {person.name}
          </button>
        </form>
      </section>
    </div>
  );
}
