import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { FormPending } from '@/components/FormPending';
import { getEventConfig } from '@/lib/config';
import { shortDepartment } from '@/lib/departments';
import { ADMIN_COOKIE, readSessionValue } from '@/lib/admin-session';
import { skipNameForVisit } from '@/modules/identity/actions';
import { safeNext } from '@/modules/identity/logic';
import { askingNames } from '@/modules/identity/server';
import { joinAsPerson } from '@/modules/points/actions';
import { currentPlayer, findByStaffNumber } from '@/modules/points/server';
import { buttonClass, cardClass } from '@/components/ui/classes';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Welcome' };

type Params = { staff?: string; state?: string; next?: string; from?: string };

const field =
  'mt-1 block min-h-12 w-full rounded-lg border border-line bg-background px-4 text-lg text-ink focus:border-primary';
const primary = buttonClass('primary', 'lg', 'w-full');

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((w) => !/^(bin|binti|bt|b|a\/l|a\/p)$/i.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

/**
 * The first page on a new phone or laptop: type your staff number and
 * confirm the name it finds is you. From then on everything this device does (points,
 * photos, feedback, the door gift) is linked to that person.
 */
export default async function WelcomePage({ searchParams }: { searchParams: Promise<Params> }) {
  const config = getEventConfig();
  const params = await searchParams;
  const next = safeNext(params.next);
  if (!config.features.leaderboard) redirect(next);

  const me = await currentPlayer();
  const keep = `next=${encodeURIComponent(next)}`;

  // Straight from the event code: only stop here if this phone still has to
  // say who it is.
  if (params.from === 'pass' && (me || !(await askingNames()))) redirect(next);

  if (me) {
    return (
      <section className={cardClass('rise rounded-2xl p-6 text-center')}>
        <p className="eyebrow">Welcome back</p>
        <h1 className="mt-1 text-2xl font-bold text-ink">{me.name}</h1>
        <p className="mt-1 text-ink-soft">This device is yours. Everything counts for you.</p>
        <Link href={next} className={`${primary} mt-5`}>
          Continue <span aria-hidden="true">→</span>
        </Link>
        <p className="mt-4 text-sm text-ink-soft">
          Not you? <Link href="/me">Sign out on My points</Link>
        </p>
      </section>
    );
  }

  // Step 1 is typing a staff number; step 2 is "Are you ...?".
  const typed = (params.staff ?? '').slice(0, 40);
  const who = typed.trim() ? await findByStaffNumber(typed) : null;
  const secretariat = Boolean(readSessionValue((await cookies()).get(ADMIN_COOKIE)?.value));

  return (
    <div className="space-y-5">
      <header className="text-center">
        <p className="eyebrow">{config.event.shortName}</p>
        <h1 className="mt-1 text-3xl font-bold text-ink">Welcome! Who are you?</h1>
        <p className="mt-2 text-ink-soft">
          Type your staff number once on this device. After that everything you do is yours.
        </p>
      </header>

      {who ? (
        // Step 2: are you sure this is you?
        <section className="rise rounded-2xl border-2 border-primary bg-surface p-6 text-center">
          <span
            aria-hidden="true"
            className="mx-auto grid size-20 place-items-center rounded-full bg-primary text-2xl font-bold text-on-primary"
          >
            {initials(who.name)}
          </span>
          <h2 className="mt-3 text-sm font-semibold uppercase tracking-wide text-ink-soft">
            Are you
          </h2>
          <p className="text-2xl font-bold text-ink">{who.name}?</p>
          <p className="mt-1 text-ink-soft">
            {[who.title, shortDepartment(config, who.department)].filter(Boolean).join(', ')}
          </p>

          <form action={joinAsPerson} className="mt-5 space-y-3 text-left">
            <FormPending label="Signing you in" />
            <input type="hidden" name="attendeeId" value={who.id} />
            <input type="hidden" name="from" value="welcome" />
            <input type="hidden" name="next" value={next} />
            <input type="hidden" name="staffNo" value={typed} />
            <button type="submit" className={primary}>
              Yes, that is me
            </button>
          </form>
          <Link
            href={`/welcome?${keep}`}
            className="mt-3 inline-flex min-h-11 items-center font-semibold text-ink-soft"
          >
            No, that is not me
          </Link>
        </section>
      ) : (
        // Step 1: type your staff number.
        <section className={cardClass('rise rounded-2xl p-5')}>
          <form method="get" action="/welcome" data-loader="Finding you" className="space-y-3">
            <input type="hidden" name="next" value={next} />
            <label htmlFor="welcome-staff" className="block text-sm font-semibold text-ink">
              Your staff number
            </label>
            <input
              id="welcome-staff"
              name="staff"
              defaultValue={typed}
              required
              autoComplete="off"
              autoCapitalize="characters"
              autoFocus
              inputMode="text"
              placeholder="e.g. 10012345"
              className={`${field} font-mono tracking-wide`}
            />
            <button type="submit" className={primary}>
              Continue
            </button>
          </form>
          {typed.trim() || params.state === 'wrong' ? (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-warning bg-warning/10 p-3 font-semibold text-ink"
            >
              That staff number is not on the list. Check it and try again.
            </p>
          ) : null}
        </section>
      )}

      <p className="text-center text-sm text-ink-soft">
        Not on the list? Ask any committee member: they will add you, then you can try again.
      </p>

      {secretariat ? (
        <form action={skipNameForVisit} className="text-center">
          <input type="hidden" name="next" value={next} />
          <button type="submit" className={buttonClass('secondary', 'md')}>
            Secretariat: skip for this visit
          </button>
        </form>
      ) : null}
    </div>
  );
}
