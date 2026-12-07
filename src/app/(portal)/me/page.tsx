import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { getEventConfig } from '@/lib/config';
import { shortDepartment } from '@/lib/departments';
import { getData } from '@/data';
import { joinAsPerson, joinLeaderboard, leaveLeaderboard } from '@/modules/points/actions';
import { cookies, headers } from 'next/headers';

import { DEVICE_COOKIE, readDeviceId } from '@/lib/device';
import { LIMITS, rateLimit } from '@/lib/rate-limit';
import { findByName } from '@/modules/points/logic';
import { POINT_LABELS, POINT_RULES, POINTS, type PointKind } from '@/modules/points/logic';
import { formatClock, formatShortDate, resolveEventNow } from '@/lib/time';
import {
  attendanceRules,
  currentPlayer,
  earlyInstantFor,
  loadScoreboard,
} from '@/modules/points/server';
import { AlertsOptIn } from '@/modules/announce/components/AlertsOptIn';
import { InstallApp } from '@/components/InstallApp';
import { FormPending } from '@/components/FormPending';
import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';
import { readBackupMode } from '@/modules/backup/server';
import { PointsTips } from '@/modules/points/components/PointsTips';
import { tipsFor } from '@/modules/points/tips-server';
import { ThemeSwitch } from '@/components/ThemeSwitch';
import { readPortalTheme } from '@/lib/theme-server';
import { pageNowParam } from '@/lib/test-clock-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'My points' };

const MESSAGES: Record<string, { text: string; good: boolean }> = {
  joined: { text: 'You are in. Everything this device does now counts for you.', good: true },
  left: { text: 'Signed out. This device no longer collects points for anyone.', good: true },
  'no-match': {
    text: 'That staff number is not on the list. Check it, or ask the registration desk.',
    good: false,
  },
  'taken-wrong': {
    text: 'That staff number is not theirs. Try again, or ask the registration desk.',
    good: false,
  },
  missing: { text: 'Type your staff number.', good: false },
  'too-many': { text: 'Too many tries. Wait a few minutes, or ask the secretariat.', good: false },
};

/** Which activities count, in the order people will meet them. */
const EARN_ORDER: PointKind[] = [
  'joined',
  'checkIn',
  'onTime',
  'feedback',
  'poll',
  'photo',
  'question',
  'reaction',
  'comment',
];

export default async function MyPointsPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; find?: string; who?: string; wrong?: string }>;
}) {
  const config = getEventConfig();
  if (!config.features.leaderboard) notFound();

  const { state, find, who, wrong } = await searchParams;
  const message = wrong ? MESSAGES['taken-wrong'] : state ? MESSAGES[state] : undefined;
  const me = await currentPlayer();
  // Fresh right after joining or acting (the page says what happened), so the
  // new points show; otherwise the shared copy, a few seconds old at most.
  const board = me ? await loadScoreboard({ shared: !state && !wrong }) : null;
  const rules = await attendanceRules();
  // This person's own scan each day, early or not, for the arrival card.
  const myArrivals = me
    ? await Promise.all(
        rules.map(async (rule) => {
          const scan = (
            await getData()
              .checkIns.listByDay(rule.dayId)
              .catch(() => [])
          ).find((c) => c.attendeeId === me.id);
          if (!scan) return 'none' as const;
          const before = await earlyInstantFor(rule.dayId);
          return before && Date.parse(scan.at) < before.getTime()
            ? ('early' as const)
            : ('late' as const);
        }),
      )
    : null;
  // The suggestions, without the rank: this page already leads with it.
  const tips = me
    ? (
        await tipsFor(
          me,
          resolveEventNow({
            timezone: config.event.timezone,
            overrideParam: await pageNowParam(null),
          }),
        ).catch(() => [])
      ).filter((t) => t.key !== 'rank')
    : [];
  const score = me ? board?.scores.get(me.id) : undefined;
  const row = me ? board?.people.find((p) => p.attendeeId === me.id) : undefined;

  // Not signed in yet: the names that match what was typed, and, when someone
  // has already joined as the person picked, who it is.
  const typed = (find ?? '').slice(0, 60);
  const data = getData();
  const searching = !me && typed.trim().length >= 3;
  // Slowed down per phone and per address, so the names cannot be read out in bulk.
  let tooManyFinds = false;
  if (searching) {
    const device = readDeviceId((await cookies()).get(DEVICE_COOKIE)?.value) ?? 'none';
    const address = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
    tooManyFinds =
      !rateLimit(`find:${device}`, LIMITS.nameFind).allowed ||
      !rateLimit(`find-ip:${address}`, LIMITS.nameFindAddress).allowed;
  }
  const choices = searching && !tooManyFinds ? findByName(await data.attendees.list(), typed) : [];
  const taken = !me && state === 'taken' && who ? await data.attendees.get(who.slice(0, 64)) : null;

  const backupOn = await readBackupMode().catch(() => false);
  // Only what is switched on is worth offering.
  // Arriving has its own card above, day by day, so it is not listed twice.
  const offered = EARN_ORDER.filter(
    (kind) =>
      kind !== 'checkIn' &&
      kind !== 'onTime' &&
      (kind !== 'feedback' || config.features.feedback) &&
      (kind !== 'poll' || config.features.polls) &&
      (kind !== 'photo' || config.features.photoWall) &&
      // The portal's own Q&A is only open in backup mode (Slido is down). While
      // Slido runs, questions there earn nothing here, so the row is left off,
      // unless this person already has some from an earlier switch.
      (kind !== 'question' ||
        (config.features.qa && (backupOn || (score?.counts.question ?? 0) > 0))) &&
      (kind !== 'reaction' || config.features.reactions) &&
      (kind !== 'comment' || config.features.comments),
  );

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">Leaderboard</p>
        <h1 className="mt-1 text-2xl font-bold text-ink">My points</h1>
      </header>

      {message ? (
        <p
          role={message.good ? 'status' : 'alert'}
          className={`rounded-lg border p-3 font-semibold ${
            message.good
              ? 'border-success bg-success/10 text-ink'
              : 'border-warning bg-warning/10 text-ink'
          }`}
        >
          {message.text}
        </p>
      ) : null}

      {me ? (
        <section className="rise overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="flex flex-wrap items-end justify-between gap-4 p-5">
            <div className="min-w-0">
              <p className="text-sm text-ink-soft">Signed in as</p>
              <p className="text-xl font-bold text-ink">{me.name}</p>
              <p className="text-sm text-ink-soft">{shortDepartment(config, me.department)}</p>
            </div>
            <div className="text-right">
              <p className="text-5xl font-bold tabular-nums leading-none text-gradient">
                {score?.total ?? 0}
              </p>
              <p className="mt-1 text-sm font-semibold text-ink-soft">
                points
                {me.isSecretariat
                  ? ', secretariat are not ranked'
                  : row
                    ? `, number ${row.rank} of ${board?.people.length ?? 0}`
                    : ''}
              </p>
            </div>
          </div>
          {/* Two equal buttons side by side on a phone, natural width from tablet up. */}
          <div className="grid grid-cols-2 gap-2 border-t border-line bg-muted p-3 sm:flex">
            <Link
              href="/leaderboard"
              aria-label="See the leaderboard"
              className={buttonClass('primary', 'md', 'w-full sm:w-auto')}
            >
              <span className="sm:hidden">Leaderboard</span>
              <span className="hidden sm:inline">See the leaderboard</span>
            </Link>
            <form action={leaveLeaderboard} className="contents sm:block">
              <button
                type="submit"
                aria-label="Not you? Sign out"
                className={buttonClass('secondary', 'md', 'w-full sm:w-auto')}
              >
                <span className="sm:hidden">Sign out</span>
                <span className="hidden sm:inline">Not you? Sign out</span>
              </button>
            </form>
          </div>
        </section>
      ) : (
        <section className={cardClass('rise rounded-2xl p-5')}>
          <h2 className="text-lg font-bold text-ink">Join the leaderboard</h2>
          <p className="mt-1 text-ink-soft">
            Once, on your own phone. Then taking part earns you points.
            {config.features.luckyDraw
              ? ' If you win the lucky draw, this device tells you too.'
              : ''}
          </p>

          {taken ? (
            <form action={joinAsPerson} className="mt-4 space-y-3">
              <FormPending label="Signing you in" />
              <input type="hidden" name="attendeeId" value={taken.id} />
              <p className="font-semibold text-ink">
                {taken.name} is already signed in on another phone.
              </p>
              <p className="text-ink-soft">
                If that is you (a new phone, or you cleared your browser), type your staff number to
                use this device too.
              </p>
              <div>
                <label htmlFor="proof-staff-no" className="block text-sm font-semibold text-ink">
                  Your staff number
                </label>
                <input
                  id="proof-staff-no"
                  name="staffNo"
                  required
                  autoComplete="off"
                  className={fieldClass('mt-1 block min-h-12 w-full px-4 text-lg')}
                />
              </div>
              <button type="submit" className={buttonClass('primary', 'lg', 'w-full')}>
                This is me
              </button>
              <Link href="/me">Not you? Find your own name</Link>
            </form>
          ) : (
            <>
              {/* A plain form that reloads the page with matches, so it needs no JavaScript. */}
              <form method="get" action="/me" data-loader="Finding you" className="mt-4 space-y-3">
                <div>
                  <label htmlFor="find-name" className="block text-sm font-semibold text-ink">
                    Type your name
                  </label>
                  <input
                    id="find-name"
                    name="find"
                    defaultValue={typed}
                    autoComplete="off"
                    placeholder="For example Aisyah"
                    minLength={3}
                    className={fieldClass('mt-1 block min-h-12 w-full px-4 text-lg')}
                  />
                </div>
                <button type="submit" className={buttonClass('primary', 'lg', 'w-full')}>
                  Find me
                </button>
              </form>

              {typed.trim().length > 0 && typed.trim().length < 3 ? (
                <p className="mt-4 text-ink-soft">Type at least three letters of your name.</p>
              ) : null}
              {searching ? (
                tooManyFinds ? (
                  <p role="alert" className="mt-4 font-semibold text-ink">
                    Too many searches from this device. Wait a few minutes, or ask the registration
                    desk.
                  </p>
                ) : choices.length === 0 ? (
                  <p
                    role="status"
                    className="mt-4 rounded-lg border border-warning bg-warning/10 p-3 font-semibold text-ink"
                  >
                    Nobody on the list has that name. Type the start of your first or last name, or
                    ask the registration desk.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-2" aria-label="Names that match">
                    {choices.map((person) => (
                      <li key={person.id}>
                        <form action={joinAsPerson}>
                          <FormPending label="Signing you in" />
                          <input type="hidden" name="attendeeId" value={person.id} />
                          <button
                            type="submit"
                            className="pick-me group"
                            aria-label={`That is me: ${person.name}`}
                          >
                            <span aria-hidden="true" className="pick-me-initials">
                              {person.name
                                .split(/\s+/)
                                .filter((w) => !/^(bin|binti|bt|b|a\/l|a\/p)$/i.test(w))
                                .slice(0, 2)
                                .map((w) => w[0])
                                .join('')
                                .toUpperCase()}
                            </span>
                            <span className="min-w-0 grow basis-36 text-left">
                              <span className="block font-bold text-ink">{person.name}</span>
                              <span className="block text-sm text-ink-soft">
                                {[person.title, shortDepartment(config, person.department)]
                                  .filter(Boolean)
                                  .join(', ')}
                              </span>
                            </span>
                            <span className="pick-me-cta">
                              That is me <span aria-hidden="true">→</span>
                            </span>
                          </button>
                        </form>
                      </li>
                    ))}
                  </ul>
                )
              ) : null}

              <details className="mt-5">
                <summary className="cursor-pointer text-sm font-semibold text-ink-soft">
                  Or sign in with your staff number
                </summary>
                <form
                  action={joinLeaderboard}

                  className="mt-3 space-y-3"
                >
                  <FormPending label="Signing you in" />
                  <div>
                    <label htmlFor="staff-no" className="block text-sm font-semibold text-ink">
                      Staff number
                    </label>
                    <input
                      id="staff-no"
                      name="staffNo"
                      required
                      autoCapitalize="characters"
                      autoComplete="off"
                      className={fieldClass('mt-1 block min-h-12 w-full px-4 text-lg')}
                    />
                  </div>
                  <button type="submit" className={buttonClass('primary', 'lg', 'w-full')}>
                    Join
                  </button>
                </form>
              </details>
            </>
          )}
        </section>
      )}

      <PointsTips tips={tips} />

      <section aria-labelledby="attend" className={cardClass('rounded-2xl p-5')}>
        <h2 id="attend" className="text-lg font-bold text-ink">
          Come every day: points for arriving
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          Scan in at the registration desk or the kiosk each day. Each day counts on its own.
        </p>
        <ul className="mt-3 space-y-2">
          {rules.map((rule, i) => (
            <li key={rule.dayId} className="rounded-xl border border-line bg-canvas p-3">
              <p className="flex flex-wrap items-center justify-between gap-2 font-bold text-ink">
                <span>
                  {rule.label}, {formatShortDate(rule.date, config.event.timezone)}
                </span>
                {myArrivals ? (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      myArrivals[i] === 'early'
                        ? 'bg-success/15 text-success'
                        : myArrivals[i] === 'late'
                          ? 'bg-primary/15 text-primary'
                          : 'bg-muted text-ink-soft'
                    }`}
                  >
                    {myArrivals[i] === 'early'
                      ? `Arrived early: +${POINTS.checkIn + POINTS.onTime}`
                      : myArrivals[i] === 'late'
                        ? `Arrived: +${POINTS.checkIn}`
                        : 'Not scanned yet'}
                  </span>
                ) : null}
              </p>
              <p className="mt-1 text-sm text-ink-soft">
                Before <strong className="text-ink">{formatClock(rule.earlyBy.slice(-5))}</strong>:{' '}
                <strong className="text-ink">{POINTS.checkIn + POINTS.onTime} points</strong>. Later
                that day: <strong className="text-ink">{POINTS.checkIn} points</strong>. No scan: 0.
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="earn">
        <h2 id="earn" className="text-lg font-bold text-ink">
          More ways to earn points
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          Points add up by themselves. People on the same points share a place, and the secretariat
          may add bonus points.
        </p>
        <ul className="stagger mt-3 grid gap-2 sm:grid-cols-2">
          {offered.map((kind) => {
            const done = score?.counts[kind] ?? 0;
            const rule = POINT_RULES[kind];
            return (
              <li key={kind} className={cardClass('flex items-center justify-between gap-3 p-3')}>
                <span className="min-w-0">
                  <span className="block font-semibold text-ink">{POINT_LABELS[kind]}</span>
                  <span className="block text-sm text-ink-soft">
                    {[
                      me ? `Done ${done}` : null,
                      rule ? rule.charAt(0).toUpperCase() + rule.slice(1) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-primary/15 px-3 py-1 font-bold tabular-nums text-primary">
                  +{POINTS[kind]}
                </span>
              </li>
            );
          })}
        </ul>
        {score?.bonus ? (
          <p className="mt-3 rounded-xl border border-primary bg-primary/10 p-3 font-semibold text-ink">
            Bonus from the secretariat: +{score.bonus}. Thank you for taking part.
          </p>
        ) : null}
        <p className="mt-3 text-sm text-ink-soft">
          Points count that you sent a form, never what you wrote.
        </p>
      </section>

      <InstallApp />
      <AlertsOptIn />
      <ThemeSwitch theme={await readPortalTheme(config.branding)} />
    </div>
  );
}
