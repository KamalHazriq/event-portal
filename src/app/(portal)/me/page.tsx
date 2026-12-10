import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { getEventConfig } from '@/lib/config';
import { shortDepartment } from '@/lib/departments';
import { getData } from '@/data';
import { joinLeaderboard, leaveLeaderboard } from '@/modules/points/actions';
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
import { pageNowParam } from '@/lib/test-clock-server';
import { PageHero } from '@/components/PageHero';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'My points' };

const MESSAGES: Record<string, { text: string; good: boolean }> = {
  joined: { text: 'You are in. Everything this device does now counts for you.', good: true },
  left: { text: 'Signed out. This device no longer collects points for anyone.', good: true },
  'no-match': {
    text: 'That staff number is not on the list. Check it and try again.',
    good: false,
  },
  wrong: {
    text: 'That staff number is not on the list. Check it and try again.',
    good: false,
  },
  missing: { text: 'Type your staff number.', good: false },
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
  searchParams: Promise<{ state?: string }>;
}) {
  const config = getEventConfig();
  if (!config.features.leaderboard) notFound();

  const { state } = await searchParams;
  const message = state ? MESSAGES[state] : undefined;
  const me = await currentPlayer();
  // Fresh right after joining or acting (the page says what happened), so the
  // new points show; otherwise the shared copy, a few seconds old at most.
  const board = me ? await loadScoreboard({ shared: !state }) : null;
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
      <PageHero eyebrow="Leaderboard" title="My points" icon="medal" />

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
              href={row ? '/leaderboard#me' : '/leaderboard'}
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

          <form action={joinLeaderboard} className="mt-4 space-y-3">
            <FormPending label="Signing you in" />
            <div>
              <label htmlFor="staff-no" className="block text-sm font-semibold text-ink">
                Your staff number
              </label>
              <input
                id="staff-no"
                name="staffNo"
                required
                autoCapitalize="characters"
                autoComplete="off"
                placeholder="e.g. 10012345"
                className={fieldClass('mt-1 block min-h-12 w-full px-4 font-mono text-lg')}
              />
            </div>
            <button type="submit" className={buttonClass('primary', 'lg', 'w-full')}>
              Join
            </button>
          </form>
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
    </div>
  );
}
