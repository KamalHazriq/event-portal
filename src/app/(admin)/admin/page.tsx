import type { Metadata } from 'next';
import Link from 'next/link';

import { testModeOn } from '@/modules/test-mode/server';
import { hiddenAdminPages } from '@/components/admin-pages';
import { AutoRefresh } from '@/components/AutoRefresh';
import { Icon, type IconName } from '@/components/icons';
import { formatBytes } from '@/modules/uploads/logic';
import { errorsSince } from '@/modules/errors/logic';
import { readErrorLog } from '@/modules/errors/server';
import { clearServerErrors } from '@/modules/errors/actions';
import { TestErrorButton } from '@/modules/errors/TestErrorButton';
import { localClock } from '@/modules/reports/logic';
import { getData } from '@/data';
import { moderationOn, PHOTO_KEYS } from '@/modules/photos/logic';
import { requireAdmin } from '@/lib/admin-guard';
import { closeFinalFeedback, openFinalFeedback } from '@/modules/feedback/admin-actions';
import { EVENT_FORM_ID, FINAL_OPENED_KEY } from '@/modules/feedback/logic';
import { readFormSettings } from '@/modules/feedback/settings';
import { setFeedbackTarget } from '@/modules/big-screen/actions';
import { freezePoints, setLeaderboardLock, unfreezePoints } from '@/modules/points/actions';
import { readFreeze } from '@/modules/points/server';
import { faceSearchAllowed } from '@/modules/faces/server';
import { FinalLeaderboardCard } from '@/modules/points/components/FinalLeaderboardCard';
import { getEventConfig } from '@/lib/config';
import { departmentsWithoutShortName } from '@/lib/departments';
import { isPlaceholderUrl, looksUnconfirmed } from '@/lib/placeholder';
import { formatClock, formatShortDate, resolveEventNow } from '@/lib/time';
import { arrivalRate, resolveCheckInDay } from '@/modules/check-in/logic';
import { buildAgenda, findNowAndNext } from '@/modules/schedule/logic';
import { loadInsightsInput } from '@/modules/insights/load';
import { buildAlerts } from '@/modules/insights/logic';
import { InstallApp } from '@/components/InstallApp';
import { NetworkArt } from '@/components/NetworkArt';
import { AlertsOptIn } from '@/modules/announce/components/AlertsOptIn';
import { buttonClass, capsLabelClass, cardClass } from '@/components/ui/classes';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Secretariat' };

/**
 * How much the database may hold. Neon's free plan stops writes at 0.5 GB
 * per project; on a paid plan set DB_LIMIT_MB to what you are happy to pay for.
 */
const DB_LIMIT_MB = Number(process.env.DB_LIMIT_MB) > 0 ? Number(process.env.DB_LIMIT_MB) : 512;
const DB_LIMIT_BYTES = DB_LIMIT_MB * 1024 * 1024;
const DB_LIMIT_LABEL =
  DB_LIMIT_MB >= 1024 ? `${Math.round((DB_LIMIT_MB / 1024) * 10) / 10} GB` : `${DB_LIMIT_MB} MB`;

function greeting(minutes: number): string {
  if (minutes < 12 * 60) return 'Good morning';
  if (minutes < 18 * 60) return 'Good afternoon';
  return 'Good evening';
}

type Stat = {
  label: string;
  value: string;
  of?: string;
  note: string;
  href: string;
  icon: IconName;
  /** 0 to 100 for a progress ring, when the number has a total. */
  percent?: number;
  alert?: boolean;
};

/** A number in the stat row, with an optional ring showing how far along it is. */
function StatTile({ stat }: { stat: Stat }) {
  return (
    <Link
      href={stat.href}
      className="pressable card-hover group relative flex min-h-32 flex-col justify-between overflow-hidden rounded-xl border border-line bg-surface p-4 no-underline sm:min-h-36 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <p className={capsLabelClass('text-ink-soft sm:text-xs')}>{stat.label}</p>
        <span
          className={[
            'flex size-9 shrink-0 items-center justify-center rounded-lg',
            stat.alert ? 'bg-warning/15 text-warning' : 'bg-primary/15 text-primary',
          ].join(' ')}
        >
          <Icon name={stat.icon} className="size-[1.1rem]" />
        </span>
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <p className="text-3xl font-bold leading-none tabular-nums tracking-tight text-ink sm:text-4xl">
            {stat.value}
            {stat.of ? (
              <span className="text-xl font-semibold text-ink-soft"> / {stat.of}</span>
            ) : null}
          </p>
          <p className="mt-2 text-xs text-ink-soft sm:text-sm">{stat.note}</p>
        </div>
        {stat.percent !== undefined ? (
          <svg
            viewBox="0 0 36 36"
            className="hidden size-14 shrink-0 -rotate-90 2xl:block"
            aria-hidden="true"
          >
            <circle
              cx="18"
              cy="18"
              r="15.5"
              fill="none"
              strokeWidth="3.5"
              className="stroke-muted"
            />
            <circle
              cx="18"
              cy="18"
              r="15.5"
              fill="none"
              strokeWidth="3.5"
              strokeLinecap="round"
              className="ring-draw stroke-primary"
              pathLength={100}
              strokeDasharray={`${stat.percent} 100`}
            />
          </svg>
        ) : null}
      </div>
    </Link>
  );
}

/**
 * Attendance for the Overview: the day with the most check-ins so far. On
 * Day 2 nobody scans again, so this shows Day 1's full attendance instead of
 * an empty Day 2.
 */
async function bestHeadcount(
  days: { id: string; label: string; date: string }[],
  today: string,
): Promise<{ label: string; arrived: number; expected: number } | null> {
  const data = getData();
  const sofar = days.filter((d) => d.date <= today);
  const list = sofar.length > 0 ? sofar : days.slice(0, 1);
  const counts = await Promise.all(
    list.map(async (d) => ({ label: d.label, ...(await data.checkIns.headcount(d.id)) })),
  );
  let best = counts[0] ?? null;
  for (const c of counts) if (best && c.arrived > best.arrived) best = c;
  return best;
}

/** The row that opens a folded card: its name, what is inside, and an arrow. */
function FoldSummary({ title, note }: { title: string; note: string }) {
  return (
    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 [&::-webkit-details-marker]:hidden">
      <span className="min-w-0">
        <span className="block font-bold text-ink">{title}</span>
        <span className="block text-sm text-ink-soft">{note}</span>
      </span>
      <Icon
        name="arrow"
        className="size-5 shrink-0 rotate-90 text-ink-soft transition-transform group-open:-rotate-90"
      />
    </summary>
  );
}

type Tile = { href: string; label: string; icon: IconName; badge?: string };

export default async function AdminHomePage({
  searchParams,
}: {
  searchParams: Promise<{ points?: string; final?: string }>;
}) {
  const session = await requireAdmin('/admin');
  const params = await searchParams;

  const config = getEventConfig();
  const hidden = hiddenAdminPages(config.features, await testModeOn());
  const now = resolveEventNow({ timezone: config.event.timezone });
  const day = resolveCheckInDay(config.days, now);
  const live = findNowAndNext(buildAgenda(config), now);
  // From the day after the last one: the closing controls are still needed
  // on the last evening, so nothing moves until then.
  const over = now.date > (config.days.at(-1)?.date ?? now.date);

  const data = getData();
  const photosModerated = config.features.photoWall
    ? moderationOn(await data.settings.get(PHOTO_KEYS.moderation).catch(() => null))
    : false;
  const [health, headcount, summaries, waitingPhotos, people] = await Promise.all([
    data.healthCheck(),
    bestHeadcount(config.days, now.date),
    data.feedback.summaries(),
    photosModerated ? data.photos.list('pending') : Promise.resolve([]),
    data.attendees.count().catch(() => 0),
  ]);
  // The final feedback: closed until opened from here at the closing.
  const finalFeedback = config.features.feedback
    ? {
        open: (await readFormSettings(EVENT_FORM_ID)).open,
        openedAt: await data.settings.get(FINAL_OPENED_KEY),
        answers: summaries.find((s) => s.formId === EVENT_FORM_ID)?.responses ?? 0,
      }
    : null;
  // Freeze the points and lock the leaderboard, before the podium reveal.
  const freeze = config.features.leaderboard ? await readFreeze() : null;
  const missingShort =
    config.departments.length > 0
      ? departmentsWithoutShortName(config, await data.attendees.departments().catch(() => []))
      : [];
  // The "to do" lines from Insights, so nothing urgent hides under More.
  const toDo = buildAlerts(await loadInsightsInput(config, now)).filter((a) => a.tone === 'act');

  // What is still a placeholder, so the secretariat sees what is left before
  // the event. Disappears once everything is filled in.
  const unpublished = config.resources.filter((r) => isPlaceholderUrl(r.url));
  const unconfirmed = config.speakers.filter((s) =>
    looksUnconfirmed(`${s.name} ${s.title ?? ''} ${s.bio ?? ''}`),
  );
  const todo: string[] = [
    ...(people === 0 ? ['Upload the participant list (Attendees page).'] : []),
    ...(unpublished.length > 0
      ? [
          `${unpublished.length} resource link${unpublished.length === 1 ? '' : 's'} (${unpublished
            .map((r) => r.title)
            .join(', ')}). Shown as "coming soon" until set.`,
        ]
      : []),
    ...(unconfirmed.length > 0
      ? [`Speakers still to confirm: ${unconfirmed.map((s) => s.name).join(', ')}.`]
      : []),
    ...(isPlaceholderUrl(config.event.portalUrl) ? ['The portal address for the QR codes.'] : []),
    ...(() => {
      const open = config.days
        .flatMap((d) => d.sessions)
        .filter((s) => !s.hidden && looksUnconfirmed(`${s.title} ${s.description} ${s.room}`));
      return open.length > 0
        ? [
            `Session details still to confirm (time or room): ${open.map((s) => s.title).join('; ')}.`,
          ]
        : [];
    })(),
    ...(missingShort.length > 0
      ? [
          `A short name for ${missingShort.length === 1 ? 'this department' : 'these departments'} (like CORES): ${missingShort.join(', ')}. Shown in full until then.`,
        ]
      : []),
    ...(() => {
      const open = (config.info?.sections ?? []).flatMap((s) =>
        s.items.filter((i) => looksUnconfirmed(i.text)).map((i) => i.label),
      );
      return open.length > 0
        ? [`${config.info?.title ?? 'Info page'}: ${open.join(', ')}. Shown as "coming soon".`]
        : [];
    })(),
  ];

  const [dbBytes, uploadCount, allComments, serverErrors, approvedPhotos, pollAnswers, likeMap] =
    await Promise.all([
      data.databaseBytes().catch(() => null),
      data.uploads
        .list()
        .then((u) => u.length)
        .catch(() => 0),
      config.features.comments ? data.comments.listAll().catch(() => []) : Promise.resolve([]),
      readErrorLog().catch(() => []),
      config.features.photoWall
        ? data.photos.list('approved').catch(() => [])
        : Promise.resolve([]),
      data.polls
        .list()
        .then((polls) => Promise.all(polls.map((poll) => data.polls.votes(poll.id))))
        .then((lists) => lists.reduce((sum, v) => sum + v.length, 0))
        .catch(() => 0),
      config.features.photoWall
        ? data.photos.likeCounts().catch(() => new Map<string, number>())
        : Promise.resolve(new Map<string, number>()),
    ]);
  const waitingComments = allComments.filter((c) => c.status === 'pending').length;
  const shownComments = allComments.filter(
    (c) => c.status === 'approved' && !c.sessionId.startsWith('photo:'),
  ).length;
  const photoComments = allComments.filter(
    (c) => c.status === 'approved' && c.sessionId.startsWith('photo:'),
  ).length;
  const photoLikes = approvedPhotos.reduce((sum, p) => sum + (likeMap.get(p.id) ?? 0), 0);
  const realNow = new Date();
  const errorsLastHour = errorsSince(serverErrors, new Date(realNow.getTime() - 60 * 60_000));
  const errorsRecent = errorsSince(serverErrors, new Date(realNow.getTime() - 15 * 60_000)) > 0;
  const dbPercent =
    dbBytes === null ? 0 : Math.min(100, Math.round((dbBytes / DB_LIMIT_BYTES) * 100));
  const rate = headcount ? arrivalRate(headcount.arrived, headcount.expected) : null;
  const answers = summaries.reduce((sum, s) => sum + s.responses, 0);
  const rated = summaries.filter((s) => s.averageRating !== null);
  const average =
    rated.length > 0
      ? rated.reduce((sum, s) => sum + (s.averageRating ?? 0) * s.responses, 0) /
        Math.max(
          1,
          rated.reduce((sum, s) => sum + s.responses, 0),
        )
      : null;

  const stats: Stat[] = [
    {
      label: headcount ? `Arrived, ${headcount.label}` : 'Arrived',
      value: String(rate?.arrived ?? 0),
      of: String(rate?.expected ?? 0),
      note: rate
        ? rate.remaining === 0
          ? 'Everyone came'
          : `${rate.remaining} did not check in`
        : 'Nobody expected yet',
      href: '/admin/headcount',
      icon: 'users',
      percent: rate?.percent ?? 0,
    },
    {
      label: 'Feedback',
      value: String(answers),
      note: average === null ? 'No ratings yet' : `Average ${average.toFixed(1)} out of 5`,
      href: '/admin/feedback',
      icon: 'star',
    },
    // Only when photos are waiting: a zero here says nothing.
    ...(waitingPhotos.length > 0
      ? [
          {
            label: 'Photos waiting',
            value: String(waitingPhotos.length),
            note: 'Need a look before the slideshow',
            href: '/admin/photos',
            icon: 'image' as const,
            alert: true,
          },
        ]
      : []),
    // Comments waiting for approval, when there are any to look at.
    ...(config.features.comments && waitingComments > 0
      ? [
          {
            label: 'Comments waiting',
            value: String(waitingComments),
            note: 'Approve them on Comments',
            href: '/admin/comments',
            icon: 'message' as const,
            alert: true,
          },
        ]
      : []),
    ...(config.features.photoWall
      ? [
          {
            label: 'Photos shared',
            value: String(approvedPhotos.length),
            note: `${photoLikes} ${photoLikes === 1 ? 'like' : 'likes'}, ${photoComments} ${photoComments === 1 ? 'comment' : 'comments'}`,
            href: '/admin/photos',
            icon: 'image' as const,
          },
        ]
      : []),
    ...(config.features.comments
      ? [
          {
            label: 'Session comments',
            value: String(shownComments),
            note: 'On the talks so far',
            href: '/admin/comments',
            icon: 'message' as const,
          },
        ]
      : []),
    {
      label: 'Poll answers',
      value: String(pollAnswers),
      note: 'Across every poll',
      href: '/admin/polls',
      icon: 'chart',
    },
  ];

  // The pages used most during the event, as big gold tiles, with what waits on each.
  const eventTiles: Tile[] = [
    { href: '/admin/desk', label: 'Check in', icon: 'scan' },
    { href: '/admin/headcount', label: 'Headcount', icon: 'users' },
    { href: '/admin/big-screen', label: 'Stage control', icon: 'monitor' },
    {
      href: '/admin/photos',
      label: 'Photos',
      icon: 'image',
      badge:
        waitingPhotos.length > 0
          ? `${waitingPhotos.length} ${waitingPhotos.length === 1 ? 'photo' : 'photos'} to approve`
          : undefined,
    },
    {
      href: '/admin/comments',
      label: 'Comments',
      icon: 'message',
      badge:
        waitingComments > 0
          ? `${waitingComments} ${waitingComments === 1 ? 'comment' : 'comments'} to approve`
          : undefined,
    },
    { href: '/admin/announce', label: 'Announce', icon: 'megaphone' },
    { href: '/admin/lucky-draw', label: 'Lucky draw', icon: 'ticket' },
    { href: '/admin/name-picker', label: 'Name picker', icon: 'dice' },
  ];
  // After the event the results come first; the event-day pages fold away.
  const tile = (href: string) => eventTiles.find((t) => t.href === href);
  const afterTiles: Tile[] = [
    { href: '/admin/reports', label: 'Reports', icon: 'download' },
    { href: '/admin/feedback', label: 'Feedback', icon: 'star' },
    { href: '/admin/photos', label: 'Photos', icon: 'image', badge: tile('/admin/photos')?.badge },
    {
      href: '/admin/comments',
      label: 'Comments',
      icon: 'message',
      badge: tile('/admin/comments')?.badge,
    },
    { href: '/admin/insights', label: 'Insights', icon: 'chart' },
    { href: '/admin/points', label: 'Points', icon: 'crown' },
    ...(faceSearchAllowed()
      ? [{ href: '/admin/faces', label: 'Face search', icon: 'scan' as const }]
      : [{ href: '/admin/polls', label: 'Polls', icon: 'poll' as const }]),
    { href: '/admin/setup', label: 'Next event', icon: 'calendar' },
  ];
  const quick = over ? afterTiles : eventTiles;
  const folded = over
    ? [
        { href: '/admin/live', label: 'Live control', icon: 'live' as const },
        ...eventTiles.filter((t) => !afterTiles.some((a) => a.href === t.href)),
      ]
    : [];
  const onNow = live.live[0];
  const clock = `${String(Math.floor(now.minutes / 60)).padStart(2, '0')}:${String(now.minutes % 60).padStart(2, '0')}`;

  // Pressed once each, around the closing.
  const controls = (
    <>
      {finalFeedback ? (
        <section
          aria-labelledby="final-feedback"
          className={cardClass(`p-5 ${finalFeedback.open ? 'border-success' : 'border-[#E2A93B]'}`)}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="final-feedback" className="font-bold text-ink">
              Final feedback
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                finalFeedback.open ? 'bg-success text-canvas' : 'bg-muted text-ink-soft'
              }`}
            >
              {finalFeedback.open ? 'Open' : 'Not open yet'}
            </span>
          </div>
          {finalFeedback.open ? (
            <>
              <p className="mt-1 text-sm text-ink-soft">
                {finalFeedback.openedAt
                  ? `Opened at ${localClock(finalFeedback.openedAt, config.event.timezone)}. `
                  : ''}
                {finalFeedback.answers} {finalFeedback.answers === 1 ? 'answer' : 'answers'} so far.
                Home shows the button to it.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <form action={setFeedbackTarget}>
                  <input type="hidden" name="target" value="event" />
                  <button type="submit" className={buttonClass('primary', 'md')}>
                    Show its QR on the big screen
                  </button>
                </form>
                <Link href="/admin/feedback/event" className={buttonClass('secondary', 'md')}>
                  See the answers
                </Link>
                <form action={closeFinalFeedback}>
                  <button type="submit" className={buttonClass('secondary', 'md')}>
                    Close it again
                  </button>
                </form>
              </div>
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-ink-soft">
                The whole-summit feedback form is hidden until you open it at the closing.
              </p>
              {/* Two steps, since opening can send an alert to every phone. */}
              <details className="mt-3">
                <summary className={buttonClass('primary', 'md', 'cursor-pointer list-none')}>
                  Open the final feedback…
                </summary>
                <form action={openFinalFeedback} className="mt-3 space-y-3">
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input
                      type="checkbox"
                      name="alert"
                      defaultChecked
                      className="mt-0.5 size-5 accent-primary"
                    />
                    <span>
                      Also send an alert to every phone and put up a banner
                      <span className="block text-ink-soft">
                        The alert goes once only, even if you open it again.
                      </span>
                    </span>
                  </label>
                  <button type="submit" className={buttonClass('primary', 'md')}>
                    Yes, open it now
                  </button>
                </form>
              </details>
            </>
          )}
        </section>
      ) : null}

      {freeze ? (
        <section
          id="points-freeze"
          aria-labelledby="points-freeze-h"
          className={cardClass(`scroll-mt-24 p-5 ${freeze.frozen ? 'border-[#E2A93B]' : ''}`)}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="points-freeze-h" className="font-bold text-ink">
              Points and leaderboard
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                freeze.frozen ? 'bg-[#E2A93B] text-canvas' : 'bg-success text-canvas'
              }`}
            >
              {freeze.frozen ? 'Frozen' : 'Counting live'}
            </span>
          </div>
          {freeze.frozen ? (
            <>
              <p className="mt-1 text-sm text-ink-soft">
                Frozen at {localClock(freeze.frozen.at, config.event.timezone)} by{' '}
                {freeze.frozen.by}. Nothing done since counts. The podium, My points, the numbers
                screen and the most liked photos all show what it was then.{' '}
                {freeze.locked
                  ? 'The leaderboard is locked: attendees see their points but not their place.'
                  : 'The leaderboard is shown: attendees see their final place.'}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <form action={setLeaderboardLock}>
                  <input type="hidden" name="lock" value={freeze.locked ? 'off' : 'on'} />
                  <button type="submit" className={buttonClass('primary', 'md')}>
                    {freeze.locked ? 'Show the final leaderboard' : 'Lock the leaderboard again'}
                  </button>
                </form>
                <details>
                  <summary className={buttonClass('secondary', 'md', 'cursor-pointer list-none')}>
                    Unfreeze…
                  </summary>
                  <form action={unfreezePoints} className="mt-2 space-y-2">
                    <p className="max-w-md text-sm text-ink-soft">
                      Points count live again, including anything people did while frozen.
                    </p>
                    <button type="submit" className={buttonClass('secondary', 'md')}>
                      Yes, unfreeze the points
                    </button>
                  </form>
                </details>
              </div>
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-ink-soft">
                Before the podium: freeze everyone&apos;s points as they are now and hide each
                attendee&apos;s place, so the winners stay a surprise.
              </p>
              {/* Two steps, so it is never pressed by accident. */}
              <details className="mt-3">
                <summary className={buttonClass('primary', 'md', 'cursor-pointer list-none')}>
                  Freeze points and lock the leaderboard…
                </summary>
                <form action={freezePoints} className="mt-3 space-y-2">
                  <p className="max-w-md text-sm text-ink-soft">
                    Give any last bonus points first: once frozen, bonuses cannot change. You can
                    unfreeze later if needed.
                  </p>
                  <button type="submit" className={buttonClass('primary', 'md')}>
                    Yes, freeze the points now
                  </button>
                </form>
              </details>
            </>
          )}
        </section>
      ) : null}
      {freeze ? <FinalLeaderboardCard /> : null}
    </>
  );

  return (
    <div className="space-y-6 lg:space-y-8">
      <AutoRefresh intervalMs={30_000} enabled={!now.isOverride} />

      <section
        data-theme="dark"
        className="relative flex flex-wrap items-end justify-between gap-6 overflow-hidden rounded-2xl px-5 py-6 text-ink sm:px-7 sm:py-8"
        style={{
          backgroundColor: config.branding.brand.navy,
          backgroundImage: `radial-gradient(70% 140% at 100% 0%, color-mix(in srgb, ${config.branding.brand.primary} 60%, transparent) 0%, transparent 62%), radial-gradient(50% 90% at 0% 100%, rgba(226,169,59,.16) 0%, transparent 60%)`,
        }}
      >
        <span aria-hidden="true" className="blue-band-glow" />
        <NetworkArt />
        <div className="relative">
          <p className="eyebrow">
            {over
              ? `After the event, ${formatShortDate(now.date, config.event.timezone)}`
              : day
                ? `${day.label}, ${formatShortDate(day.date, config.event.timezone)}`
                : 'Secretariat'}
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            {greeting(now.minutes)},{' '}
            <span className="gold-shine bg-clip-text text-transparent">{session.operator}</span>
          </h1>
          <p className="mt-3 text-ink-soft">
            {over ? (
              'The event has ended. The results and downloads are below.'
            ) : onNow ? (
              <>
                On now: <span className="font-semibold text-ink">{onNow.title}</span>
              </>
            ) : live.next ? (
              <>
                Next: <span className="font-semibold text-ink">{live.next.title}</span> at{' '}
                {formatClock(live.next.start)}
              </>
            ) : (
              'Nothing scheduled right now.'
            )}
          </p>
        </div>
        {over ? (
          <Link href="/admin/reports" className={buttonClass('primary', 'lg', 'relative gap-2')}>
            <Icon name="download" className="size-4" />
            Download the report
          </Link>
        ) : (
          <Link href="/admin/live" className={buttonClass('primary', 'lg', 'relative gap-2')}>
            <Icon name="live" className="size-4" />
            Open live control
            <span className="font-mono text-sm font-semibold">{clock}</span>
          </Link>
        )}
      </section>

      {toDo.length > 0 ? (
        <section
          aria-labelledby="attention"
          className="rounded-xl border border-warning bg-surface p-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="attention" className="font-bold text-ink">
              Needs attention ({toDo.length})
            </h2>
            <Link href="/admin/insights" className="text-sm font-semibold text-primary">
              All insights
            </Link>
          </div>
          <ul className="mt-2 space-y-2">
            {toDo.slice(0, 3).map((alert) => (
              <li key={alert.text} className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-ink">{alert.text}</span>
                {alert.href ? (
                  <Link href={alert.href} className={buttonClass('secondary', 'sm')}>
                    {alert.action ?? 'Open'}
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* The pages used most during the event. Everything else is in the menu. */}
      <nav aria-label="Quick tiles" className="stagger grid grid-cols-2 gap-3 sm:grid-cols-4">
        {quick
          .filter((t) => !hidden.includes(t.href))
          .map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className="pressable card-hover group relative flex flex-col items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-3 py-5 text-center no-underline hover:border-[#E2A93B]"
            >
              <span className="grid size-14 place-items-center rounded-2xl bg-gradient-to-b from-[#F7D57A] to-[#E2A93B] text-[#0B1F45] shadow-md transition-transform group-hover:scale-105">
                <Icon name={t.icon} className="size-7" />
              </span>
              <span className="font-bold text-ink">{t.label}</span>
              {t.badge ? (
                <span className="rounded-full bg-warning px-2.5 py-0.5 text-xs font-bold text-canvas">
                  {t.badge}
                </span>
              ) : null}
            </Link>
          ))}
      </nav>

      <section
        aria-label="At a glance"
        className="stagger grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] sm:gap-4 max-sm:[&>*:first-child:nth-last-child(odd)]:col-span-2"
      >
        {stats.map((stat) => (
          <StatTile key={stat.label} stat={stat} />
        ))}
      </section>

      {over ? (
        <details className={cardClass('group p-0')} open={Boolean(params.points || params.final)}>
          <FoldSummary
            title="Closing controls"
            note={[
              finalFeedback ? `Final feedback ${finalFeedback.open ? 'open' : 'closed'}` : null,
              freeze ? `Points ${freeze.frozen ? 'frozen' : 'counting live'}` : null,
              'Final leaderboard',
            ]
              .filter(Boolean)
              .join(' · ')}
          />
          <div className="space-y-4 border-t border-line p-4">{controls}</div>
        </details>
      ) : (
        controls
      )}

      {folded.length > 0 ? (
        <details className={cardClass('group p-0')}>
          <FoldSummary
            title="Event-day pages"
            note="Live control, check in, stage control and the draws"
          />
          <ul className="grid gap-2 border-t border-line p-4 sm:grid-cols-2 lg:grid-cols-3">
            {folded
              .filter((t) => !hidden.includes(t.href))
              .map((t) => (
                <li key={t.href}>
                  <Link
                    href={t.href}
                    className={buttonClass('secondary', 'md', 'w-full justify-start')}
                  >
                    <Icon name={t.icon} className="size-5 shrink-0 text-primary" />
                    {t.label}
                  </Link>
                </li>
              ))}
          </ul>
        </details>
      ) : null}

      {todo.length > 0 ? (
        <section
          aria-labelledby="todo"
          className="rounded-xl border border-warning/60 bg-warning/10 p-5"
        >
          <h2 id="todo" className="font-bold text-ink">
            {over ? 'Still empty on the portal' : 'Still to fill in before the event'}
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink">
            {todo.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-ink-soft">
            Fill these in yourself: speakers and the agenda are on the{' '}
            <Link href="/admin/agenda">Agenda page</Link>; the info page and resource links are on
            the <Link href="/admin/event-info">Event info page</Link>.
          </p>
        </section>
      ) : null}

      <section className="grid gap-3 md:grid-cols-2">
        <div className={cardClass('p-4 text-sm')}>
          <p className="flex items-center gap-2 font-bold text-ink">
            <span
              aria-hidden="true"
              className={`size-2 rounded-full ${health.ok ? 'live-dot bg-success' : 'bg-warning'}`}
            />
            Storage
          </p>
          {health.ok && dbBytes !== null ? (
            <>
              <p className="mt-1 text-ink">
                <strong>{formatBytes(dbBytes)}</strong>
                <span className="text-ink-soft"> used of {DB_LIMIT_LABEL}</span>
              </p>
              <span className="mt-2 block h-2 w-full overflow-hidden rounded-full bg-muted">
                <span
                  className={`block h-full rounded-full ${dbPercent >= 80 ? 'bg-live' : 'bg-primary'}`}
                  style={{ width: `${dbPercent}%` }}
                />
              </span>
              <p
                className={`mt-1 ${dbPercent >= 80 ? 'font-semibold text-live' : 'text-ink-soft'}`}
              >
                {dbPercent >= 80
                  ? 'Nearly full. Download the photos, then remove old ones.'
                  : `${people} attendees · ${uploadCount} uploaded ${uploadCount === 1 ? 'file' : 'files'}`}
              </p>
            </>
          ) : (
            <p className={`mt-1 ${health.ok ? 'text-ink-soft' : 'font-semibold text-warning'}`}>
              {health.detail}
            </p>
          )}
        </div>
        <div
          className={`rounded-xl border p-4 text-sm ${
            errorsRecent ? 'border-live bg-live/10' : 'border-line bg-surface'
          }`}
        >
          <p id="server-errors" className="flex items-center gap-2 font-bold text-ink">
            <span
              aria-hidden="true"
              className={`size-2 rounded-full ${errorsRecent ? 'bg-live' : 'live-dot bg-success'}`}
            />
            Server errors
          </p>
          <p className={`mt-1 ${errorsRecent ? 'font-semibold text-live' : 'text-ink'}`}>
            {errorsLastHour === 0
              ? 'None in the last hour.'
              : `${errorsLastHour} in the last hour.`}
          </p>
          {serverErrors.length > 0 ? (
            <ul className="mt-2 space-y-1">
              {serverErrors.slice(0, 3).map((e) => (
                <li key={`${e.at}-${e.page}`} className="text-ink-soft">
                  <span className="font-semibold text-ink tabular-nums">
                    {localClock(e.last, config.event.timezone)}
                  </span>{' '}
                  <span className="break-all">{e.page}</span>
                  {e.count > 1 ? ` (×${e.count})` : ''}:{' '}
                  <span className="break-words">{e.message}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <TestErrorButton />
            {serverErrors.length > 0 ? (
              <form action={clearServerErrors}>
                <button type="submit" className={buttonClass('secondary', 'sm')}>
                  Clear the list
                </button>
              </form>
            ) : null}
          </div>
        </div>
      </section>

      {/* This device: install it, and get team alerts. Done once, so it sits at the bottom. */}
      <div className="grid gap-3 md:grid-cols-2 empty:hidden">
        <InstallApp laptopSteps />
        <AlertsOptIn team />
      </div>
    </div>
  );
}
