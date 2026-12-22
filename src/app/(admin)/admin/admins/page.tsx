import type { Metadata } from 'next';
import { setTestMode } from '@/modules/test-mode/actions';
import { testModeOn } from '@/modules/test-mode/server';

import { AutoRefresh } from '@/components/AutoRefresh';
import { getData } from '@/data';
import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import {
  agoLabel,
  collapseActivity,
  pageLabel,
  presenceRows,
  SHOWN_MS,
} from '@/modules/admins/logic';
import { resetLeaderboardSignIns, signEveryoneOut } from '@/modules/admins/actions';
import { localClock } from '@/modules/reports/logic';
import { ClearAllButPhotos } from '@/modules/checklist/components/ClearAllButPhotos';
import { FormPending } from '@/components/FormPending';
import { cardClass } from '@/components/ui/classes';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { FoldCard } from '@/components/admin/FoldCard';
import { eventIsOver } from '@/lib/event-over';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Admins' };

/** Reads the clock and the store once, outside the component's render. */
async function loadAdmins(operator: string) {
  const data = getData();
  const now = Date.now();
  const [seen, recent] = await Promise.all([
    data.activity.seenSince(new Date(now - SHOWN_MS).toISOString()),
    data.activity.recent(120),
  ]);
  return {
    now,
    desks: presenceRows(seen, operator, now),
    log: collapseActivity(recent).slice(0, 40),
  };
}

/**
 * Who is signed in and what the desks have done (Module 6: two or three
 * admins at once). Desk labels only, never a person's name, and the log
 * never names an attendee.
 */
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function AdminsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const over = eventIsOver();
  const testMode = await testModeOn();
  const session = await requireAdmin('/admin/admins');
  const config = getEventConfig();
  const { desks, log, now } = await loadAdmins(session.operator);
  const here = desks.filter((d) => d.active).length;

  return (
    <div className="space-y-5">
      <AutoRefresh intervalMs={15_000} />

      <AdminPageHeader title="Admins" />

      <section className={cardClass()}>
        <h2 className="font-bold text-ink">Signed in now: {here}</h2>
        <ul className="mt-2 divide-y divide-line">
          {desks.map((desk) => (
            <li key={desk.operator} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
              <span
                aria-hidden="true"
                className={`size-2.5 shrink-0 rounded-full ${desk.active ? 'bg-success' : 'bg-line'}`}
              />
              <span className="font-mono font-semibold text-ink">{desk.operator}</span>
              {desk.isYou ? (
                <span className="rounded bg-primary px-1.5 text-xs font-bold text-on-primary">
                  You
                </span>
              ) : null}
              <span className="ml-auto text-right text-sm text-ink-soft">
                {pageLabel(desk.page)}, {desk.active ? 'here now' : desk.ago}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-ink-soft">
          A desk counts as here for 30 minutes after its last page.
        </p>
      </section>

      <section
        id="test-mode"
        aria-labelledby="test-mode-h"
        className={cardClass('scroll-mt-24 space-y-3')}
      >
        <h2 id="test-mode-h" className="text-lg font-bold text-ink">
          Test mode
        </h2>
        {params.testmode === 'off' ? (
          <p
            role="status"
            className="rounded-lg border border-success p-3 text-sm font-semibold text-success"
          >
            Test mode is off. The testing tools are gone and the test participant is off the list.
          </p>
        ) : null}
        <p className="text-sm text-ink-soft">
          Test mode is <strong className="text-ink">{testMode ? 'ON' : 'OFF'}</strong>. It adds the
          Test plan, the Tour, pretend time and a test participant.{' '}
          {testMode
            ? over
              ? 'The event is done, so it can go off now.'
              : 'Turn it off before the first guest arrives.'
            : null}
        </p>
        <form action={setTestMode}>
          <input type="hidden" name="mode" value={testMode ? 'off' : 'on'} />
          <button
            type="submit"
            className={`min-h-11 rounded-lg px-5 font-bold ${
              testMode ? 'bg-primary text-on-primary' : 'border border-line text-ink'
            }`}
          >
            {testMode ? 'Turn test mode off' : 'Turn test mode on'}
          </button>
        </form>
      </section>

      <section className={cardClass()}>
        <h2 className="font-bold text-ink">What was done</h2>
        {log.length === 0 ? (
          <p className="mt-2 text-ink-soft">Nothing yet. Changes made by any desk appear here.</p>
        ) : (
          <ol className="mt-2 divide-y divide-line">
            {log.map((entry) => (
              <li
                key={entry.id}
                className="grid grid-cols-[4.5rem_1fr] gap-x-3 py-2 text-sm sm:grid-cols-[4.5rem_6rem_1fr]"
              >
                <span
                  className="tabular-nums text-ink-soft"
                  title={agoLabel(now - new Date(entry.at).getTime())}
                >
                  {localClock(entry.at, config.event.timezone)}
                </span>
                <span className="font-mono font-semibold text-ink max-sm:order-3 max-sm:col-start-2 max-sm:text-xs max-sm:font-normal max-sm:text-ink-soft">
                  {entry.operator}
                </span>
                <span className="text-ink">
                  {entry.action}
                  {entry.count > 1 ? (
                    <span className="ml-2 rounded bg-muted px-1.5 text-xs font-bold tabular-nums text-ink">
                      {entry.count} times
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <FoldCard
        id="resets"
        title="Resets"
        note={
          over
            ? 'Careful: clearing deletes the event results for good'
            : 'Start again after testing, or sign everyone out'
        }
        open={!over || Boolean(params.reset ?? params.error ?? params.cleared)}
        className="space-y-3"
      >
        {params.reset !== undefined ? (
          <p
            role="status"
            className="rounded-lg border border-success bg-success/10 p-3 font-semibold text-ink"
          >
            Done. {String(params.reset)} {params.reset === '1' ? 'phone was' : 'phones were'} signed
            out. Each one types their staff number again.
          </p>
        ) : null}
        {params.error ? (
          <p
            role="alert"
            className="rounded-lg border-2 border-warning bg-warning/10 p-3 font-semibold text-ink"
          >
            Tick the box to confirm.
          </p>
        ) : null}

        <ClearAllButPhotos
          back="/admin/admins"
          cleared={params.cleared === 'all'}
          confirmProblem={params.cleared === 'confirm'}
        />

        <form action={signEveryoneOut} className={cardClass('space-y-3')}>
          <FormPending label="Signing every desk out" />
          <p className="font-bold text-ink">Sign every desk out</p>
          <p className="text-ink-soft">
            Every desk, yours too, enters the PIN again. For a lost phone, say.
          </p>
          <label className="flex min-h-11 items-center gap-3 text-ink">
            <input type="checkbox" name="confirm" value="yes" className="size-5" />
            Yes, sign every desk out
          </label>
          <button type="submit" className="min-h-11 rounded-lg bg-live px-5 font-bold text-canvas">
            Sign every desk out
          </button>
        </form>

        {/* The welcome sign in ("That is me") is the same phone link, so this is for everyone. */}
        <form action={resetLeaderboardSignIns} className={cardClass('space-y-3')}>
          <FormPending label="Resetting" />
          <p className="font-bold text-ink">Sign every participant out</p>
          <p className="text-ink-soft">
            Every participant phone asks for its staff number again. Points, photos and feedback
            stay.
          </p>
          <label className="flex min-h-11 items-center gap-3 text-ink">
            <input type="checkbox" name="confirm" value="yes" className="size-5" />
            Yes, sign every participant phone out
          </label>
          <button type="submit" className="min-h-11 rounded-lg bg-live px-5 font-bold text-canvas">
            Sign every participant out
          </button>
        </form>
      </FoldCard>

      <section className={cardClass('text-sm')}>
        <p className="font-semibold text-ink">Adding a desk</p>
        <p className="mt-1 text-ink-soft">
          Open /admin on the new device, enter the PIN and a label such as desk-2. Do not use a
          person&apos;s name.
        </p>
      </section>
    </div>
  );
}
