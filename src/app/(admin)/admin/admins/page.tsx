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

      <AdminPageHeader title="Admins">
        Every desk signs in with the PIN and its own label, and they all work on the same numbers at
        once.
      </AdminPageHeader>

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
          A desk shows as here while it has a page open, and for half an hour after it goes quiet.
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
          Test mode is <strong className="text-ink">{testMode ? 'ON' : 'OFF'}</strong>. While it is
          on, the secretariat has the Test plan, the Tour, the pretend-time clock and the test
          participant, so every part of the portal can be tried before the event. Switching it off
          removes all of that: the pages leave the menu, pretend time stops working, and the test
          participant is taken off the list.{' '}
          {over
            ? 'The event is done, so it can go off now.'
            : 'Do it before the first guest arrives.'}
        </p>
        <details>
          <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold text-primary">
            What it adds, and what switching it off removes
          </summary>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-line bg-canvas p-3">
              <h3 className="text-sm font-bold text-ink">What test mode adds (while it is on)</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-soft">
                <li>
                  <strong className="text-ink">Test plan</strong>: the checklist with progress bar,
                  the Latest labels and the log, under Set up.
                </li>
                <li>
                  <strong className="text-ink">Tour</strong>: the one-page demo, with a link at the
                  foot of the menu.
                </li>
                <li>
                  <strong className="text-ink">Pretend time</strong>: make this device act as if it
                  were any session, from the Test plan, the Tour or the clock bar.
                </li>
                <li>
                  <strong className="text-ink">Test participant</strong>: a pretend person to sign
                  in as on a phone.
                </li>
                <li>The &ldquo;Test mode is on&rdquo; banner across the top of every page.</li>
              </ul>
            </div>
            <div className="rounded-lg border border-line bg-canvas p-3">
              <h3 className="text-sm font-bold text-ink">What turning it off removes</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-soft">
                <li>
                  The Test plan and the Tour leave the menu, and their addresses redirect here.
                </li>
                <li>
                  Pretend time stops working, and this device goes back to the real clock at once.
                </li>
                <li>Test Participant is taken off the participant list.</li>
                <li>The banner and the clock bar disappear.</li>
              </ul>
              <h3 className="mt-3 text-sm font-bold text-ink">What it leaves alone</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-soft">
                <li>
                  Rehearsal data (check ins, points, comments, votes). Clear it with &ldquo;Clear
                  everything except photos&rdquo; under Resets below.
                </li>
                <li>
                  The time override on the web address (<code>?now=</code>) belongs to the server
                  setting <code>ALLOW_TIME_OVERRIDE</code>, which is no longer set on the live
                  server, so pretend time is off there.
                </li>
              </ul>
            </div>
          </div>
        </details>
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
            Everyone on the secretariat side, you included, has to enter the PIN again. Use it for a
            lost phone or a clean start. The PIN itself does not change.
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
            Every participant phone goes back to &ldquo;Welcome! Who are you?&rdquo; and people pick
            their name again. Their points, photos and feedback stay, and come back when they pick
            their name. They keep the event code. Use it after testing, before the event.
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
          On the new phone or laptop, open /admin, enter the PIN and a label such as desk-2. Use
          labels, never a person&apos;s name, so this log holds no personal data. The log never
          names an attendee either.
        </p>
      </section>
    </div>
  );
}
