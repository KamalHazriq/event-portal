import type { Metadata } from 'next';
import Link from 'next/link';

import { testModeOn } from '@/modules/test-mode/server';
import { ADMIN_GROUPS, hiddenAdminPages } from '@/components/admin-pages';
import { AutoRefresh } from '@/components/AutoRefresh';
import { Icon, type IconName } from '@/components/icons';
import { formatBytes } from '@/modules/uploads/logic';
import { getData } from '@/data';
import { moderationOn, PHOTO_KEYS } from '@/modules/photos/logic';
import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { STYLE_INFO, STYLES } from '@/lib/look';
import { setStyle } from '@/modules/look/actions';
import { readStyle } from '@/modules/look/server';
import { departmentsWithoutShortName } from '@/lib/departments';
import { isPlaceholderUrl, looksUnconfirmed } from '@/lib/placeholder';
import { formatClock, formatShortDate, resolveEventNow } from '@/lib/time';
import { questionsChannel, readBackupMode } from '@/modules/backup/server';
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
            className="hidden size-14 shrink-0 -rotate-90 sm:block"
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

export default async function AdminHomePage() {
  const session = await requireAdmin('/admin');

  const config = getEventConfig();
  const hidden = hiddenAdminPages(config.features, await testModeOn());
  const now = resolveEventNow({ timezone: config.event.timezone });
  const day = resolveCheckInDay(config.days, now);
  const live = findNowAndNext(buildAgenda(config), now);

  const data = getData();
  const qaSessions = config.days.flatMap((d) => d.sessions).filter((s) => s.qaEnabled);
  const photosModerated = config.features.photoWall
    ? moderationOn(await data.settings.get(PHOTO_KEYS.moderation).catch(() => null))
    : false;
  const [health, headcount, summaries, waitingPhotos, backupOn, questionLists, people] =
    await Promise.all([
      data.healthCheck(),
      day ? data.checkIns.headcount(day.id) : Promise.resolve(null),
      data.feedback.summaries(),
      photosModerated ? data.photos.list('pending') : Promise.resolve([]),
      config.features.qa ? readBackupMode() : Promise.resolve(false),
      config.features.qa
        ? Promise.all(qaSessions.map((s) => data.questions.listBySession(s.id)))
        : Promise.resolve([]),
      data.attendees.count().catch(() => 0),
    ]);
  const missingShort =
    config.departments.length > 0
      ? departmentsWithoutShortName(config, await data.attendees.departments().catch(() => []))
      : [];
  // The "to do" lines from Insights, so nothing urgent hides under More.
  const toDo = buildAlerts(await loadInsightsInput(config, now)).filter((a) => a.tone === 'act');

  // What is still a placeholder, so the secretariat sees what is left before
  // the event. Disappears once everything is filled in.
  const slido = config.integrations.slido;
  const unpublished = config.resources.filter((r) => isPlaceholderUrl(r.url));
  const unconfirmed = config.speakers.filter((s) =>
    looksUnconfirmed(`${s.name} ${s.title ?? ''} ${s.bio ?? ''}`),
  );
  const todo: string[] = [
    ...(people === 0 ? ['Upload the participant list (Attendees page).'] : []),
    ...(slido?.enabled && slido.eventUrl && isPlaceholderUrl(slido.eventUrl)
      ? [
          'The Slido link and code. Session pages say "the link appears here on the day" until then.',
        ]
      : []),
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

  const style = await readStyle();
  const [dbBytes, uploadCount] = await Promise.all([
    data.databaseBytes().catch(() => null),
    data.uploads
      .list()
      .then((u) => u.length)
      .catch(() => 0),
  ]);
  // Neon's free plan keeps about 0.5 GB.
  const dbPercent =
    dbBytes === null ? 0 : Math.min(100, Math.round((dbBytes / (512 * 1024 * 1024)) * 100));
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
  const waitingQuestions = questionLists.flat().filter((q) => q.status === 'pending').length;

  const stats: Stat[] = [
    {
      label: day ? `Arrived, ${day.label}` : 'Arrived',
      value: String(rate?.arrived ?? 0),
      of: String(rate?.expected ?? 0),
      note: rate ? `${rate.remaining} still to arrive` : 'Nobody expected yet',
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
    // Only when photos wait for approval: with approval off there is nothing to check.
    ...(photosModerated
      ? [
          {
            label: 'Photos waiting',
            value: String(waitingPhotos.length),
            note: waitingPhotos.length > 0 ? 'Need a look before the slideshow' : 'All caught up',
            href: '/admin/photos',
            icon: 'image' as const,
            alert: waitingPhotos.length > 0,
          },
        ]
      : []),
    backupOn
      ? {
          label: 'Questions waiting',
          value: String(waitingQuestions),
          note:
            questionsChannel() === 'portal'
              ? waitingQuestions > 0
                ? 'Approve them on Q&A'
                : 'All caught up'
              : 'Backup Q&A is on',
          href: '/admin/qa',
          icon: 'message',
          alert: waitingQuestions > 0,
        }
      : {
          label: 'Q&A and polls',
          value: 'Slido',
          note: 'The portal backup is ready if needed',
          href: '/admin/qa',
          icon: 'message',
        },
  ];

  const quick: { href: string; label: string; icon: IconName; badge?: string }[] = [
    { href: '/admin/desk', label: 'Check in', icon: 'scan' },
    { href: '/admin/polls', label: 'Polls', icon: 'poll' },
    {
      href: '/admin/qa',
      label: 'Q&A',
      icon: 'message',
      badge:
        waitingQuestions > 0
          ? `${waitingQuestions} ${waitingQuestions === 1 ? 'question' : 'questions'} waiting`
          : undefined,
    },
    {
      href: '/admin/photos',
      label: 'Photos',
      icon: 'image',
      badge:
        waitingPhotos.length > 0
          ? `${waitingPhotos.length} ${waitingPhotos.length === 1 ? 'photo' : 'photos'} to approve`
          : undefined,
    },
    { href: '/admin/big-screen', label: 'Big screen', icon: 'monitor' },
  ];
  const badgeFor = (href: string) => quick.find((t) => t.href === href)?.badge;
  const onNow = live.live[0];
  const clock = `${String(Math.floor(now.minutes / 60)).padStart(2, '0')}:${String(now.minutes % 60).padStart(2, '0')}`;

  return (
    <div className="space-y-10">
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
            {day
              ? `${day.label}, ${formatShortDate(day.date, config.event.timezone)}`
              : 'Secretariat'}
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            {greeting(now.minutes)},{' '}
            <span className="gold-shine bg-clip-text text-transparent">{session.operator}</span>
          </h1>
          <p className="mt-3 text-ink-soft">
            {onNow ? (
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
        <Link href="/admin/live" className={buttonClass('primary', 'lg', 'relative gap-2')}>
          <Icon name="live" className="size-4" />
          Open live control
          <span className="font-mono text-sm font-semibold">{clock}</span>
        </Link>
      </section>

      {/* The five things used most, as big tiles, with what is waiting on each. */}
      <nav
        aria-label="Quick tiles"
        className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
      >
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

      {/* This phone: install it, and get team alerts (set-up reminders, things waiting). */}
      <div className="grid gap-3 md:grid-cols-2 empty:hidden">
        <InstallApp laptopSteps />
        <AlertsOptIn team />
      </div>

      <Link
        href="/admin/test-plan"
        className="card-hover pressable flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-3 no-underline hover:border-primary"
      >
        <span className="font-bold text-ink">Before the event: the test plan</span>
        <span className="text-sm text-ink-soft">
          Every step to check, as an attendee and as the secretariat
        </span>
      </Link>

      <section
        aria-label="At a glance"
        className="stagger grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
      >
        {stats.map((stat) => (
          <StatTile key={stat.label} stat={stat} />
        ))}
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

      {todo.length > 0 ? (
        <section
          aria-labelledby="todo"
          className="rounded-xl border border-warning/60 bg-warning/10 p-5"
        >
          <h2 id="todo" className="font-bold text-ink">
            Still to fill in before the event
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink">
            {todo.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-ink-soft">
            Fill these in yourself: speakers and the agenda are on the{' '}
            <Link href="/admin/agenda">Agenda page</Link>; the info page, resource links and Slido
            are on the <Link href="/admin/event-info">Event info page</Link>.
          </p>
        </section>
      ) : null}

      {ADMIN_GROUPS.filter((group) => !group.folded).map((group) => (
        <section key={group.name} aria-labelledby={`g-${group.name}`}>
          <h2
            id={`g-${group.name}`}
            className={capsLabelClass('mb-3 text-ink-soft tracking-label-wide')}
          >
            {group.name}
          </h2>
          <ul className="stagger grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-3 2xl:grid-cols-4">
            {group.pages
              .filter((page) => !hidden.includes(page.href))
              .map((page) => (
                <li key={page.href}>
                  <Link
                    href={page.href}
                    className="pressable card-hover group flex h-full items-center gap-2.5 rounded-xl border border-line bg-surface p-3 no-underline sm:gap-4 sm:p-4"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#E2A93B]/15 text-[#E2A93B] transition-colors group-hover:bg-[#E2A93B] group-hover:text-[#0B1F45] sm:size-11 sm:rounded-xl">
                      <Icon name={page.icon} />
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 text-sm font-bold leading-tight text-ink sm:text-base">
                        {page.title}
                        <Icon
                          name="arrow"
                          className="size-4 -translate-x-1 text-primary opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100"
                        />
                      </span>
                      {badgeFor(page.href) ? (
                        <span className="mt-1 inline-block rounded-full bg-warning px-2 py-0.5 text-xs font-bold text-canvas">
                          {badgeFor(page.href)}
                        </span>
                      ) : null}
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}

      {ADMIN_GROUPS.filter((group) => group.folded).map((group) => (
        <section key={group.name} id="more" aria-labelledby="more-heading" className="scroll-mt-24">
          <h2
            id="more-heading"
            className={capsLabelClass('mb-3 text-ink-soft tracking-label-wide')}
          >
            More tools
          </h2>
          <ul className="grid grid-cols-2 gap-2 xl:grid-cols-3">
            {group.pages
              .filter((page) => !hidden.includes(page.href))
              .map((page) => (
                <li key={page.href}>
                  <Link
                    href={page.href}
                    className="card-hover pressable flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 no-underline hover:border-primary"
                  >
                    <Icon name={page.icon} className="size-4 shrink-0 text-primary" />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink">{page.title}</span>
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}

      <section className="grid gap-3 md:grid-cols-2">
        <section aria-labelledby="look" className={cardClass('p-4')}>
          <h2 id="look" className="font-bold text-ink">
            Portal style
          </h2>
          <p className="mt-1 text-sm text-ink-soft">Changes every page and the big screen.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {STYLES.map((option) => {
              const current = option === style;
              return (
                <form key={option} action={setStyle}>
                  <input type="hidden" name="style" value={option} />
                  <button
                    type="submit"
                    disabled={current}
                    aria-pressed={current}
                    title={STYLE_INFO[option].description}
                    className={`min-h-11 rounded-lg border px-4 text-sm font-semibold ${
                      current
                        ? 'border-[#E2A93B] bg-[#E2A93B]/15 text-ink'
                        : 'border-line text-ink hover:border-primary'
                    }`}
                  >
                    {STYLE_INFO[option].title}
                    {current ? <span className="sr-only"> (in use)</span> : null}
                  </button>
                </form>
              );
            })}
          </div>
        </section>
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
                <span className="text-ink-soft"> used of about 500 MB</span>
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
      </section>
    </div>
  );
}
