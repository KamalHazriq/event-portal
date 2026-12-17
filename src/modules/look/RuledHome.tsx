/**
 * The home page in the Ruled style: the most important things first, with
 * few words and big targets.
 *
 *  1. Hero: the event name in gold over the brand field, a power-grid network
 *     with a pulse, the mark as a watermark. Chips: dates (before) or the
 *     day, the venue and the Wi-Fi, under the title.
 *     Under it, the announcement bar and a "See Session Recaps" button once
 *     any day so far has summary posters.
 *  2. Now: the live talk with its actions, what is next and later.
 *  3. Actions: the open poll, the talk to rate or the summit feedback, as a
 *     big card, only while open. The pages themselves are in the tab bar
 *     (phone) and the top bar (laptop), so no tiles repeat them.
 *  4. Who's here: the people in the room, by department. Then Speakers,
 *     the weather, and the app and alerts set-up (see SetupBar).
 *  6. Did you know: a forward-looking fact that changes every few minutes.
 *  7. The photo wall, the only "Share a photo" on the page.
 *
 * Sections fade in from below as they scroll into view (ScrollReveal).
 *
 * The general Q&A lives on the venue info page.
 */
import { cookies } from 'next/headers';
import { Suspense } from 'react';
import Link from 'next/link';

import { prefetchFor } from '@/lib/prefetch';

import { Icon, type IconName } from '@/components/icons';
import { StudioGem } from '@/components/studio/StudioGem';
import { RULED_CONTAINER, slidoLink } from '@/components/ruled/RuledChrome';
import { InstallApp } from '@/components/InstallApp';
import { buttonClass, cardClass } from '@/components/ui/classes';
import { getData } from '@/data';
import type { EventConfig } from '@/lib/event-schema';
import { formatClock, formatDateRange, type EventNow } from '@/lib/time';
import { AlertsOptIn } from '@/modules/announce/components/AlertsOptIn';
import { openPoll, readBackupMode } from '@/modules/backup/server';
import {
  nowLinkSuffix,
  sessionStatus,
  type NowAndNext,
  type ResolvedSession,
} from '@/modules/schedule/logic';
import { isInteractiveSession } from '@/modules/talk/logic';
import { factFor, factFrom, FACTS_KEY, parseFacts } from '@/modules/trivia/facts';
import { ScrollReveal } from '@/components/ScrollReveal';
import { DEVICE_COOKIE, readDeviceId } from '@/lib/device';
import { photoLikes } from '@/modules/photos/social';
import { slugForFormId, talkToRate } from '@/modules/feedback/logic';
import { readFormSettings } from '@/modules/feedback/settings';

import { CountUp } from './CountUp';
import { FeedbackPrompt } from './FeedbackPrompt';
import { HomeNumbers } from './HomeNumbers';

import { HomePhotos } from './HomePhotos';
import { SetupBar } from './SetupBar';
import { ShowMore } from './ShowMore';
import { WeatherCard } from '@/modules/weather/WeatherCard';
import { latestRecapDay } from '@/modules/recap/logic';
import { loadRecap } from '@/modules/recap/server';

import { readWhoIsHere } from './who-server';

const SECTION = 'mt-8 lg:mt-10';
const H2 = 'heading-gold font-display text-2xl font-medium leading-tight text-ink sm:text-3xl';
/** Departments shown as bars before the rest fold under "Show all". */
const TOP_DEPARTMENTS = 8;

export async function RuledHome({
  config,
  now,
  nowAndNext,
  eventFeedbackOpen,
  eventFeedbackHref,
  pollOpen,
  notice,
  banner,
}: {
  config: EventConfig;
  now: EventNow;
  nowAndNext: NowAndNext;
  eventFeedbackOpen: boolean;
  eventFeedbackHref: string;
  pollOpen: boolean;
  /** The test clock notice, shown under the live panel rather than over the hero. */
  notice?: React.ReactNode;
  /** The current announcement, as a slim bar right under the hero. */
  banner?: React.ReactNode;
}) {
  const { event, features, branding } = config;
  const data = getData();
  const tz = event.timezone;
  const linkSuffix = nowLinkSuffix(now);
  // While the portal takes the questions and polls, the live talk links to its own Q&A.
  const onPortal = await readBackupMode().catch(() => false);
  const slido = onPortal ? null : slidoLink(config);
  const slidoCode = config.integrations.slido?.eventCode ?? '';

  const live = nowAndNext.live[0] ?? null;
  const beforeEvent = !nowAndNext.today && !nowAndNext.afterEventEnds;
  const next = nowAndNext.next;
  const focusDay = nowAndNext.focusDay;
  const later = (focusDay?.sessions ?? [])
    .filter((s) => sessionStatus(s, now) === 'upcoming' && s.id !== next?.id)
    .slice(0, 4);

  // The database bits, each optional: the page still renders without them.
  const deviceId = readDeviceId((await cookies()).get(DEVICE_COOKIE)?.value);
  // The talk that just ended, offered for rating unless this phone already did.
  const ended =
    features.feedback && nowAndNext.today
      ? talkToRate(nowAndNext.today.sessions, now.minutes)
      : null;
  const [photos, who, poll, savedFacts, rateOpen, recap] = await Promise.all([
    features.photoWall
      ? Promise.all([data.photos.list('approved'), photoLikes(deviceId)])
          .then(([list, likes]) =>
            list.slice(0, 16).map((p) => ({
              id: p.id,
              caption: p.caption ?? '',
              likes: likes.counts.get(p.id) ?? 0,
              liked: likes.mine.has(p.id),
            })),
          )
          .catch(() => [])
      : Promise.resolve([]),
    readWhoIsHere(config, nowAndNext.today?.id ?? null).catch(() => null),
    pollOpen ? openPoll().catch(() => null) : Promise.resolve(null),
    data.settings
      .get(FACTS_KEY)
      .then(parseFacts)
      .catch(() => null),
    ended
      ? Promise.all([
          readFormSettings(ended.id),
          deviceId ? data.feedback.hasSubmitted(ended.id, deviceId) : false,
        ])
          .then(([form, done]) => form.open && !done)
          .catch(() => false)
      : Promise.resolve(false),
    // Any day so far with summary posters: then the recap button shows.
    loadRecap()
      .then((days) => latestRecapDay(days, now.date))
      .catch(() => null),
  ]);

  const dates = formatDateRange(event.startDate, event.endDate, tz);
  // The secretariat's own list when saved, else the built-in one.
  const fact = savedFacts
    ? factFrom(savedFacts, now.date, now.minutes)
    : factFor(now.date, now.minutes);
  // "Power Summit" and the year, all in gold; the year on its own line.
  const titleParts = /^(.*?)\s+(\d{4})$/.exec(event.name.trim());
  const titleMain = titleParts?.[1] ?? event.name;
  const titleYear = titleParts?.[2] ?? '';
  // The Wi-Fi line from Venue info ("Wi-Fi": network name), shown in the hero.
  const wifi =
    config.info?.sections
      .flatMap((s) => s.items)
      .find((i) => /^wi-?fi$/i.test(i.label.trim()))
      ?.text.trim() ?? '';
  const dayNumber = nowAndNext.today
    ? config.days.findIndex((d) => d.id === nowAndNext.today?.id) + 1
    : 0;

  // Only what is open right now: these are the moments people must not miss.
  const actions: { href: string; kicker: string; title: string; label: string; icon: IconName }[] =
    [
      ...(pollOpen
        ? [
            {
              href: '/poll',
              kicker: 'Poll open now: vote before it closes',
              title: poll?.question ?? 'Have your say',
              label: 'Vote now',
              icon: 'vote' as const,
            },
          ]
        : []),
      ...(ended && rateOpen
        ? [
            {
              href: `/feedback/${slugForFormId(ended.id)}${nowLinkSuffix(now)}`,
              kicker: 'Just ended: how was it?',
              title: ended.title,
              label: 'Rate this talk',
              icon: 'star' as const,
            },
          ]
        : []),
    ];

  // The agenda leads, under the hero; Who's here comes after it.
  const whoFirst = false;
  // Colours alternate down the page: hero (blue), recap (gold), agenda (blue
  // band), Who's here (page colour), Speakers (blue card).
  const whoBlue = false;
  const bandCard = whoBlue ? 'border-white/15 bg-white/[.06]' : 'border-line bg-surface';
  // The blue band behind a section, edge to edge like the hero.
  const bandStyle = {
    backgroundColor: branding.brand.navy,
    backgroundImage: `radial-gradient(80% 70% at 100% 0%, color-mix(in srgb, ${branding.brand.primary} 60%, transparent) 0%, transparent 65%)`,
  };
  // The agenda takes the blue band, so it does not look plain.
  const agendaBlue = true;
  // Who's here: the numbers, then the departments, in a blue band edge to edge.
  // Under the bars, beside "Show all": each bar opens that department's names.
  const tapHint = (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-soft">
      <Icon name="users" className="size-3.5" />
      Tap a bar to see names
    </span>
  );
  const whoHere =
    who && who.total > 0 ? (
      <section
        aria-labelledby="who-h"
        data-reveal
        // A blue band, so Home is not all white or all black: the dark colours
        // inside, whatever the theme.
        data-theme={whoBlue ? 'dark' : undefined}
        // Edge to edge, like the hero, with a slow drifting glow behind.
        className={`${whoFirst ? 'mt-5 lg:mt-8' : SECTION} blue-band relative ml-[calc(50%-50vw)] w-screen overflow-hidden text-ink ${whoBlue ? 'py-6 sm:py-8' : ''}`}
        style={whoBlue ? bandStyle : undefined}
      >
        {whoBlue ? (
          <>
            <span aria-hidden="true" className="blue-band-glow" />
            <BandArt />
          </>
        ) : null}
        <div className={`${RULED_CONTAINER} relative`}>
          <h2 id="who-h" className={`${H2} flex items-center gap-3`}>
            <SectionIcon name="users" tone="blue" />
            Who&apos;s Here
          </h2>
          {/* Compact: the numbers in a narrow column (laptop) or a row (phone), then the departments. */}
          <div className="mt-3 grid gap-2.5 sm:mt-5 lg:grid-cols-[16rem_1fr] lg:items-stretch lg:gap-4">
            <ul className="grid grid-cols-1 gap-2 sm:gap-3 lg:grid-cols-1 lg:grid-rows-1">
              {/* Only the total: by Day 2 everyone has arrived, so no "Arrived today". */}
              {[{ icon: 'users' as const, value: who.total, label: 'Participants' }].map((s, i) => (
                <li
                  key={s.label}
                  data-reveal
                  style={{ transitionDelay: `${i * 90}ms` }}
                  className={`band-card flex min-w-0 flex-wrap items-baseline justify-center gap-x-2 rounded-xl border ${bandCard} px-2 py-1.5 text-center lg:flex-nowrap lg:items-center lg:justify-start lg:gap-3 lg:px-4 lg:py-3 lg:text-left`}
                >
                  <span
                    aria-hidden="true"
                    className="hidden size-9 shrink-0 place-items-center rounded-full bg-primary/15 text-primary lg:grid"
                  >
                    <Icon name={s.icon} className="size-5" />
                  </span>
                  <CountUp
                    value={s.value}
                    className="num-gold font-display text-lg font-semibold tabular-nums sm:text-2xl lg:text-3xl"
                  />
                  <span className="text-sm font-semibold text-ink">{s.label}</span>
                </li>
              ))}
            </ul>

            <div
              data-reveal
              style={{ transitionDelay: '90ms' }}
              className={`band-card rounded-xl border ${bandCard} p-3 sm:p-4`}
            >
              <h3 className="text-sm font-semibold text-ink">By Department</h3>
              <ul className={`mt-2 ${DEPT_GRID}`}>
                {who.departments.slice(0, TOP_DEPARTMENTS).map((d) => (
                  <DepartmentRow key={d.name} department={d} biggest={who.departments[0]!.count} />
                ))}
              </ul>
              {who.departments.length > TOP_DEPARTMENTS ? (
                // The rest open above the button, so "Show fewer" sits under the list.
                <ShowMore label={`Show all ${who.departments.length} departments`} aside={tapHint}>
                  <ul className={`mt-1.5 ${DEPT_GRID}`}>
                    {who.departments.slice(TOP_DEPARTMENTS).map((d) => (
                      <DepartmentRow
                        key={d.name}
                        department={d}
                        biggest={who.departments[0]!.count}
                      />
                    ))}
                  </ul>
                </ShowMore>
              ) : (
                <div className="mt-2">{tapHint}</div>
              )}
            </div>
          </div>
        </div>
      </section>
    ) : null;

  return (
    <div className="!max-w-none">
      <ScrollReveal />
      {/* 1. Hero: the event in gold over the brand field, with a power-grid
          network and a pulse running along it (decoration only). */}
      <section
        aria-labelledby="hero-title"
        // hero-bleed: on a laptop with no banner, it also runs up under the floating bar.
        className="hero-bleed relative -mt-8 ml-[calc(50%-50vw)] w-screen overflow-hidden lg:-mt-12"
        style={{
          backgroundColor: branding.brand.navy,
          backgroundImage: `radial-gradient(90% 80% at 100% 0%, color-mix(in srgb, ${branding.brand.primary} 70%, transparent) 0%, transparent 62%), radial-gradient(70% 60% at 0% 100%, rgba(226,169,59,.20) 0%, transparent 60%)`,
        }}
      >
        <HeroArt />
        {branding.markDarkPath ? (
          // The event mark, big and faint, as a watermark.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={branding.markDarkPath}
            alt=""
            aria-hidden="true"
            className="not-studio pointer-events-none absolute -bottom-10 -right-12 w-56 opacity-[.12] sm:w-80 lg:-bottom-16 lg:right-[6%] lg:w-[360px] lg:opacity-[.08]"
          />
        ) : null}
        {/* Studio: a glass hexagon instead. */}
        <div aria-hidden="true" className="studio-only">
          <StudioGem className="absolute right-0 top-6 hidden w-[260px] md:block lg:right-16 lg:top-10 lg:w-[300px]" />
        </div>
        <div
          className={`${RULED_CONTAINER} relative ${beforeEvent ? 'pb-12 pt-12 sm:pb-16 sm:pt-20 lg:pb-24 lg:pt-28' : 'pb-9 pt-8 sm:pb-12 sm:pt-14'}`}
        >
          {/* Gold, with a soft shine sweeping across now and then. */}
          <h1
            id="hero-title"
            className={`${beforeEvent ? 'text-display-xl sm:text-display-2xl lg:text-[5.5rem]' : 'text-display-lg sm:text-display-xl'} text-gold gold-shine hero-rise max-w-[12ch] pb-1 font-display font-bold leading-[1] tracking-tight [text-wrap:wrap]`}
          >
            {titleMain}
            {titleYear ? (
              <>
                <br />
                {titleYear}
              </>
            ) : null}
          </h1>
          {event.tagline ? (
            <p className="mt-3 max-w-[34ch] text-sm leading-normal text-on-brand/90 sm:text-base">
              {event.tagline}
            </p>
          ) : null}
          {/* The dates, venue and Wi-Fi, under the title. */}
          <p className="mt-5 flex flex-wrap gap-2">
            {beforeEvent ? (
              <span className="hero-chip">
                <Icon name="calendar" className="size-3.5" />
                {dates}
              </span>
            ) : dayNumber > 0 ? (
              <span className="hero-chip">
                <span aria-hidden="true" className="hero-dot" />
                Day {dayNumber} of {config.days.length}
              </span>
            ) : null}
            {event.venue ? (
              <span className="hero-chip">
                <Icon name="pin" className="size-3.5" />
                {event.venue}
              </span>
            ) : null}
            {wifi ? (
              <span className="hero-chip">
                <Icon name="wifi" className="size-3.5" />
                <span className="sr-only">Wi-Fi: </span>
                {wifi}
              </span>
            ) : null}
          </p>
        </div>
      </section>

      {banner ? <div className="mt-4 empty:hidden lg:mt-6">{banner}</div> : null}

      {/* The summary posters of the day before, one tap away. */}
      {recap ? (
        // Built like the Who's here cards: a dark card, a round icon badge and
        // a gold edge, so the page keeps one set of colours.
        <Link
          // The recap page lists the newest day first.
          href="/recap"
          className="band-card pressable mt-3 flex min-h-12 items-center gap-3 rounded-xl border border-[#E2A93B]/55 bg-surface px-3 py-2 text-ink no-underline lg:mt-4 lg:px-4"
        >
          {/* The gold tile of the Secretariat's main buttons. */}
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-b from-[#F7D57A] to-[#E2A93B] text-[#0B1F45] shadow-md"
          >
            <Icon name="image" className="size-5" />
          </span>
          <span className="grow font-semibold">
            See Session <span className="num-gold">Recaps</span>
          </span>
          <Icon name="arrow" className="size-5 shrink-0 text-[#E2A93B]" />
        </Link>
      ) : null}

      {whoFirst ? whoHere : null}

      {/* 2. Now: what is on now, next and later. */}
      <section
        aria-labelledby="now-next-h"
        data-reveal
        className={
          agendaBlue
            ? 'blue-band relative mt-3 ml-[calc(50%-50vw)] w-screen overflow-hidden py-4 text-ink sm:py-5 lg:mt-4'
            : 'mt-8 lg:mt-12'
        }
        style={agendaBlue ? bandStyle : undefined}
      >
        {agendaBlue ? (
          <>
            <span aria-hidden="true" className="blue-band-glow" />
            <BandArt />
          </>
        ) : null}
        <div className={agendaBlue ? `${RULED_CONTAINER} relative` : undefined}>
          <h2 id="now-next-h" className="sr-only">
            On now and next
          </h2>
          {nowAndNext.afterEventEnds ? (
            // After the last session: a proper close, not an empty schedule.
            <div className={cardClass('p-6')}>
              <p className="text-sm font-bold text-accent">That is a wrap</p>
              <p className="mt-2 font-display text-2xl font-medium leading-tight text-ink">
                Thank you for coming to {event.shortName}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                {eventFeedbackOpen ? (
                  <Link
                    href={eventFeedbackHref}
                    className={buttonClass('primary', 'lg', 'whitespace-nowrap')}
                  >
                    Tell us how it went
                  </Link>
                ) : null}
                {features.photoWall ? (
                  <Link
                    href="/photos"
                    className={buttonClass('secondary', 'lg', 'whitespace-nowrap')}
                  >
                    See the photos
                  </Link>
                ) : null}
              </div>
            </div>
          ) : (
            <div
              className={`overflow-hidden rounded-2xl border border-line bg-surface ${agendaBlue ? 'shadow-xl shadow-black/30' : ''}`}
            >
              <div className="flex items-center justify-between border-b border-line px-4 py-2.5 text-meta text-ink-soft">
                <span>
                  <span className="font-semibold text-ink">
                    {nowAndNext.today ? 'Today' : 'Coming Up'}
                  </span>
                </span>
                <Link
                  href={`/agenda${linkSuffix}`}
                  className="shrink-0 whitespace-nowrap pl-3 font-semibold text-accent"
                >
                  Full Agenda
                </Link>
              </div>
              <div className="grid md:grid-cols-[1.15fr_1fr_1fr] md:divide-x md:divide-line">
                <PanelCell
                  tag={live ? 'Happening now' : next ? 'First up' : 'Nothing scheduled'}
                  live={Boolean(live)}
                  session={live ?? next}
                  linkSuffix={linkSuffix}
                >
                  {nowAndNext.live.length > 1 ? (
                    // Parallel sessions: the others on at the same time.
                    <ul className="mt-3 space-y-1 text-body-sm">
                      {nowAndNext.live.slice(1).map((s) => (
                        <li key={s.id}>
                          <span className="text-ink-soft">Also on: </span>
                          <Link
                            href={`/session/${s.id}${linkSuffix}`}
                            className="font-semibold text-ink no-underline hover:text-primary"
                          >
                            {s.title}
                          </Link>
                          {s.room && s.type === 'meal' ? (
                            <span className="text-ink-soft"> · {s.room}</span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {live ? (
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      {live.slidoLink && slido ? (
                        <a
                          href={slido}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={buttonClass('primary', 'sm')}
                        >
                          Ask on Slido{slidoCode ? ` · ${slidoCode}` : ''}
                        </a>
                      ) : null}
                      {/* Straight to the box on the talk's page, opened and ready to type. */}
                      {features.comments && isInteractiveSession(live) ? (
                        <Link
                          href={`/session/${live.id}#comment-write`}
                          className={buttonClass('primary', 'sm')}
                        >
                          <Icon name="message" className="size-4" />
                          Write a comment
                        </Link>
                      ) : null}
                      {onPortal && live.qaEnabled && features.qa ? (
                        <Link
                          href={`/session/${live.id}#question-write`}
                          className={buttonClass('secondary', 'sm')}
                        >
                          Ask a question
                        </Link>
                      ) : null}
                    </div>
                  ) : null}
                </PanelCell>
                <PanelCell
                  tag={
                    live && next
                      ? nowAndNext.minutesUntilNext !== null
                        ? `Next, in ${nowAndNext.minutesUntilNext} min`
                        : 'Next'
                      : 'Then'
                  }
                  session={live ? next : (later[0] ?? null)}
                  linkSuffix={linkSuffix}
                />
                <div className="hidden border-t border-line p-3.5 sm:p-4 md:block md:border-t-0">
                  <p className="text-sm font-semibold text-ink-soft">Later</p>
                  {later.length === 0 ? (
                    <p className="mt-3 text-sm text-ink-soft">That is all for the day.</p>
                  ) : (
                    <ul className="mt-2">
                      {(live ? later : later.slice(1)).map((s) => (
                        <li key={s.id} className="border-t border-line first:border-t-0">
                          <Link
                            href={`/session/${s.id}${linkSuffix}`}
                            className="grid grid-cols-[4.25rem_1fr] gap-2 py-1.5 text-sm text-ink no-underline hover:text-primary"
                          >
                            <span className="tabular-nums text-ink-soft">
                              {formatClock(s.start)}
                            </span>
                            <span>{s.title}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* After the event: what everyone did together, under "That is a wrap". */}
      {nowAndNext.afterEventEnds ? <HomeNumbers eventName={event.shortName} /> : null}

      {/* 3. Actions while open, then the way to Venue info. */}
      {actions.map((a) => (
        <Link
          key={a.href}
          href={a.href}
          className="announce-card mt-6 flex flex-wrap items-center gap-4 rounded-2xl bg-primary p-4 text-on-primary no-underline shadow-lg shadow-primary/40 transition active:scale-[.98]"
        >
          <span
            aria-hidden="true"
            className="announce-icon grid size-12 shrink-0 place-items-center rounded-xl bg-on-primary/20"
          >
            <Icon name={a.icon} className="size-6" />
          </span>
          {/* The question keeps at least 13rem: on a phone the button goes underneath. */}
          <span className="min-w-0 grow basis-52">
            <span className="block text-sm font-semibold">{a.kicker}</span>
            <span className="block text-lg font-bold leading-snug">{a.title}</span>
          </span>
          {/* The full-strength blue: the lighter tint fails contrast on this white button. */}
          <span className="w-full shrink-0 rounded-lg bg-on-primary px-4 py-2.5 text-center font-bold text-[color:var(--c-primary)] sm:w-auto">
            {a.label}
          </span>
        </Link>
      ))}
      {eventFeedbackOpen ? <FeedbackPrompt href={eventFeedbackHref} /> : null}
      {/* 4. Who's here, after the agenda and anything open now (see whoFirst). Venue
          info is left out: people know the venue by now, and it is in the menu. */}
      {whoFirst ? null : whoHere}
      {/* After the event the agenda panel is gone (it says "That is a wrap"), so
          the full agenda gets its own way in, to look back. */}
      {nowAndNext.afterEventEnds ? (
        <ShortcutCard
          href="/agenda"
          title="Agenda"
          text="Look back at every session"
          icon="calendar"
          blue={bandStyle}
        />
      ) : null}
      {config.days.some((d) => d.sessions.some((s) => !s.hidden && s.speakerIds.length > 0)) ? (
        <ShortcutCard
          // Opens at today's speakers; earlier days stay above.
          href={focusDay ? `/speakers#day-${focusDay.id}` : '/speakers'}
          title="Speakers"
          text="Who is on stage"
          icon="users"
          blue={bandStyle}
        />
      ) : null}
      {/* The weather and the app set up only matter while the event is on. */}
      {nowAndNext.afterEventEnds ? null : (
        <Suspense fallback={null}>
          <WeatherCard config={config} now={now} />
        </Suspense>
      )}

      {/* 4. Get the app and alerts. The alerts card always shows while alerts are off,
          so nobody misses the talk reminders; installing folds away once the event starts. */}
      {nowAndNext.afterEventEnds ? null : (
        <SetupBar>
          <div className="mt-6 lg:hidden">
            <AlertsOptIn />
          </div>
          <details
            open={beforeEvent}
            className="group mt-6 rounded-2xl border border-line bg-surface lg:hidden"
          >
            <summary className="flex cursor-pointer list-none items-center gap-3 p-4 font-semibold text-ink">
              <span
                aria-hidden="true"
                className="grid size-9 place-items-center rounded-full bg-primary/15 text-primary"
              >
                <Icon name="bell" className="size-5" />
              </span>
              <span className="grow">
                <span className="block">Install the app</span>
                <span className="block text-sm font-normal text-ink-soft">
                  Open the portal from your home screen, like an app.
                </span>
              </span>
              <Icon
                name="arrow"
                className="size-5 shrink-0 rotate-90 text-ink-soft transition group-open:-rotate-90"
              />
            </summary>
            <div className="px-3 pb-3">
              <InstallApp className="h-full" />
            </div>
          </details>
        </SetupBar>
      )}

      {notice ? <div className="mt-6">{notice}</div> : null}

      {/* 6. Did you know: one forward-looking fact, changing every few minutes. */}
      <section
        aria-labelledby="fact-h"
        data-reveal
        className={`${SECTION} fact-card flex flex-wrap gap-4 overflow-hidden rounded-2xl border p-5 sm:flex-nowrap`}
      >
        {fact.image ? (
          // A photo when the fact has one: full width on a phone, beside the words wider up.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={fact.image}
            alt=""
            loading="lazy"
            decoding="async"
            className="-mx-5 -mt-5 aspect-[5/2] w-[calc(100%+2.5rem)] max-w-none object-cover sm:m-0 sm:aspect-square sm:w-24 sm:rounded-xl"
          />
        ) : null}
        <span
          aria-hidden="true"
          className="badge-gold grid size-12 shrink-0 place-items-center rounded-2xl"
        >
          <Icon name={factIcon(fact.topic)} className="size-6" />
        </span>
        <div className="min-w-0 basis-0 grow">
          <h2 id="fact-h" className="fact-kicker text-sm font-bold">
            Did you know?
          </h2>
          <p className="mt-1 text-base leading-snug text-ink">{fact.text}</p>
        </div>
      </section>

      {/* 7. The photo wall: the newest approved photos. */}
      {features.photoWall ? (
        <section aria-labelledby="gallery" data-reveal className={SECTION}>
          <div className="flex items-end justify-between gap-4">
            <h2 id="gallery" className={`${H2} flex items-center gap-3`}>
              <SectionIcon name="image" tone="rose" />
              Photo Wall
            </h2>
            <Link
              href="/photos"
              className={buttonClass('primary', 'sm', 'shrink-0 whitespace-nowrap')}
            >
              Share a Photo
            </Link>
          </div>
          {photos.length === 0 ? (
            <p className="mt-5 rounded-2xl border border-dashed border-line p-8 text-center text-ink-soft">
              No photos yet. Be the first.
            </p>
          ) : (
            <HomePhotos photos={photos} />
          )}
        </section>
      ) : null}
    </div>
  );
}

/**
 * A big way into Venue Info (in the bottom tabs too) or the Speakers page:
 * a photo or icon and the gold edge make it stand out.
 */
function ShortcutCard({
  href,
  title,
  text,
  icon,
  photo,
  blue,
}: {
  href: string;
  title: string;
  text: string;
  icon: IconName;
  photo?: string;
  /** The blue band's colours: a blue card, so Home takes turns with the page colour. */
  blue?: React.CSSProperties;
}) {
  return (
    <div
      data-theme={blue ? 'dark' : undefined}
      className={`venue-card mt-6 overflow-hidden rounded-2xl border ${blue ? 'border-white/15 text-ink' : 'border-accent/50 bg-surface'}`}
      style={blue}
    >
      <Link
        href={href}
        prefetch={prefetchFor(href)}
        className="group flex items-center gap-4 p-3 pr-4 no-underline transition active:scale-[.99]"
      >
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-16 w-24 shrink-0 rounded-xl object-cover sm:h-20 sm:w-32"
          />
        ) : (
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"
          >
            <Icon name={icon} className="size-6" />
          </span>
        )}
        <span className="min-w-0 grow">
          <span className="block text-lg font-bold text-ink">{title}</span>
          <span className="block text-sm text-ink-soft">{text}</span>
        </span>
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-on-accent transition group-hover:translate-x-0.5"
        >
          <Icon name="arrow" className="size-5" />
        </span>
      </Link>
    </div>
  );
}

function PanelCell({
  tag,
  live = false,
  session,
  linkSuffix,
  children,
}: {
  tag: string;
  live?: boolean;
  session: ResolvedSession | null;
  linkSuffix: string;
  children?: React.ReactNode;
}) {
  // As on the agenda: meals and breaks in gold, every session with its kind's badge.
  const golden = session?.type === 'meal' || session?.type === 'break';
  return (
    <div
      className={`border-t border-line p-3.5 first:border-t-0 sm:p-4 md:border-t-0 ${golden ? 'bg-[#E2A93B]/10' : ''}`}
    >
      <p
        // Capitals only for the short live status; longer labels read better in sentence case.
        className={`flex flex-wrap items-center gap-2 ${
          live
            ? 'text-xs font-bold uppercase tracking-label text-live'
            : 'text-sm font-semibold text-ink-soft'
        }`}
      >
        {live ? <span aria-hidden="true" className="size-2 rounded-full bg-live" /> : null}
        <span>{tag}</span>
      </p>
      {session ? (
        <>
          <h3 className="mt-1.5 font-display text-base font-semibold leading-snug text-ink sm:text-[1.05rem]">
            <Link
              href={`/session/${session.id}${linkSuffix}`}
              className="no-underline hover:text-primary"
            >
              {session.title}
            </Link>
          </h3>
          <p className="mt-1 text-sm text-ink-soft">
            {/* The start only; every talk is in the same hall, so the room only for meals. */}
            {formatClock(session.start)}
            {session.room && session.type === 'meal' ? ` · ${session.room}` : ''}
          </p>
        </>
      ) : null}
      {children}
    </div>
  );
}

/** A small picture for each "Did you know?" topic. */
const FACT_ICONS: Record<string, IconName> = {
  Malaysia: 'globe',
  'Data centres': 'cpu',
  Grid: 'bolt',
  EVs: 'car',
  AI: 'sparkle',
  'Field work': 'scan',
  Fusion: 'atom',
  Nuclear: 'atom',
  Batteries: 'battery',
  Storage: 'battery',
  Solar: 'sun',
  Hydrogen: 'drop',
  Space: 'rocket',
  Cables: 'bolt',
  'Energy trading': 'chart',
  'Market outlook': 'chart',
  Regulation: 'shield',
  'Data sovereignty': 'globe',
  Risk: 'shield',
  Robots: 'robot',
  Networks: 'wifi',
  Security: 'lock',
  Tech: 'cpu',
};
const factIcon = (topic: string): IconName => FACT_ICONS[topic] ?? 'bulb';

/** A heading's icon: a soft round badge, each section in its own colour. */
function SectionIcon({ name, tone }: { name: IconName; tone: 'blue' | 'gold' | 'rose' | 'teal' }) {
  return (
    <span
      aria-hidden="true"
      className={`badge-${tone} grid size-10 shrink-0 place-items-center rounded-full sm:size-11`}
    >
      <Icon name={name} className="size-5" />
    </span>
  );
}

/**
 * Four small departments a row; an opened one spans the row to show its names,
 * and the next ones fill the gap it leaves (dense), so no department sits alone.
 */
const DEPT_GRID = 'grid grid-flow-row-dense grid-cols-4 gap-x-3 gap-y-1.5 sm:gap-x-5';

/** One department: name, count and a thin bar; its people's names when tapped. */
function DepartmentRow({
  department: d,
  biggest,
}: {
  department: { name: string; count: number; names: string[]; checkedIn: string[] };
  biggest: number;
}) {
  return (
    <li className="min-w-0 has-[details[open]]:col-span-full">
      {/* One department open at a time: the browser closes the others in the group. */}
      <details name="who-dept" className="group/dept">
        <summary className="block cursor-pointer list-none group-open/dept:w-[calc(25%-0.6rem)]">
          <span className="flex items-baseline justify-between gap-1 text-xs">
            <span className="truncate text-ink-soft">{d.name}</span>
            <span className="font-bold tabular-nums text-ink">{d.count}</span>
          </span>
          {/* The bar, against the biggest department. */}
          <span className="mt-0.5 block h-1.5 rounded-full bg-line/60">
            <span
              className="dept-bar block h-full rounded-full bg-primary"
              style={{ width: `${Math.max(8, Math.round((d.count / (biggest || 1)) * 100))}%` }}
            />
          </span>
        </summary>
        {/* The names, under the bar; green once they have checked in. */}
        <ul className="mb-1 mt-1.5 flex flex-wrap gap-1.5">
          {d.names.map((name, i) => {
            const arrived = d.checkedIn.includes(name);
            return (
              <li
                key={`${name}-${i}`}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs ${
                  arrived
                    ? 'border-success/50 bg-success/15 font-semibold text-success'
                    : 'border-line bg-surface text-ink'
                }`}
              >
                {arrived ? <Icon name="check" className="size-3" /> : null}
                {name}
                {arrived ? <span className="sr-only"> (checked in)</span> : null}
              </li>
            );
          })}
        </ul>
      </details>
    </li>
  );
}

/** Faint grid lines and a few gold nodes across the blue band, behind the cards. */
function BandArt() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 400"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <g fill="none" stroke="#F2C14E" strokeWidth="1.2">
        <path d="M0 330 C 300 260, 620 380, 940 300 S 1300 220, 1440 260" strokeOpacity=".22" />
      </g>
      <g stroke="#9CC3FF" strokeOpacity=".14" strokeWidth="1">
        <line x1="60" y1="60" x2="240" y2="140" />
        <line x1="240" y1="140" x2="420" y2="70" />
        <line x1="1040" y1="90" x2="1220" y2="40" />
        <line x1="1220" y1="40" x2="1400" y2="150" />
        <line x1="1220" y1="40" x2="1280" y2="210" />
      </g>
      <g fill="#F7D57A" fillOpacity=".55">
        <circle cx="240" cy="140" r="3" />
        <circle cx="420" cy="70" r="2.5" />
        <circle cx="1220" cy="40" r="3" />
        <circle cx="1400" cy="150" r="2.5" />
        <circle cx="1280" cy="210" r="3" />
      </g>
    </svg>
  );
}

/**
 * The hero's decoration: soft gold energy curves and a power-grid network
 * of lines and nodes, with pulses running along it. Phones and tablets draw
 * a compact network that fills the banner; laptops draw one spread across
 * the whole width, kept light behind the words on the left. Drawn once,
 * behind the words; the pulses stop for people who ask for less motion.
 */
function HeroArt() {
  return (
    <>
      {/* Phones and tablets: the energy curves across the foot of the banner... */}
      <svg
        aria-hidden="true"
        viewBox="0 0 400 300"
        preserveAspectRatio="xMaxYMax slice"
        className="pointer-events-none absolute inset-0 h-full w-full lg:hidden"
      >
        <g fill="none" stroke="#F2C14E" strokeWidth="1.2">
          <path d="M0 250 C 120 205, 230 285, 400 175" strokeOpacity=".32" />
          <path d="M0 278 C 140 236, 250 312, 400 215" strokeOpacity=".16" />
        </g>
      </svg>
      {/* ...and the network kept in the top-right corner, beside the date chips
          and above the title, so no gold dot ever sits on a gold letter. */}
      <svg
        aria-hidden="true"
        viewBox="190 25 215 160"
        className="pointer-events-none absolute right-0 top-0 w-[42%] max-w-[16rem] lg:hidden"
      >
        <g stroke="#9CC3FF" strokeOpacity=".22" strokeWidth="1">
          <line x1="200" y1="40" x2="280" y2="95" />
          <line x1="280" y1="95" x2="360" y2="45" />
          <line x1="360" y1="45" x2="395" y2="130" />
          <line x1="280" y1="95" x2="330" y2="175" />
          <line x1="330" y1="175" x2="395" y2="130" />
          <line x1="230" y1="160" x2="330" y2="175" />
        </g>
        <path d="M280 95 L330 175 L395 130" className="hero-pulse" fill="none" />
        <g fill="#F7D57A">
          <circle cx="280" cy="95" r="3" />
          <circle cx="360" cy="45" r="2.5" />
          <circle cx="395" cy="130" r="3" />
          <circle cx="330" cy="175" r="4" />
          <circle cx="230" cy="160" r="2.5" />
        </g>
        <circle cx="330" cy="175" r="9" fill="none" stroke="#F2C14E" strokeOpacity=".45" />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 560"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block"
      >
        {/* Energy curves across the whole banner, under the words too. */}
        <g fill="none" stroke="#F2C14E" strokeWidth="1.3">
          <path d="M0 470 C 260 400, 520 540, 820 450 S 1260 330, 1440 380" strokeOpacity=".3" />
          <path d="M0 510 C 300 450, 560 580, 860 500 S 1280 390, 1440 430" strokeOpacity=".15" />
        </g>
        {/* The network, spread over the middle and the right; sparse near the words. */}
        <g stroke="#9CC3FF" strokeOpacity=".2" strokeWidth="1">
          <line x1="640" y1="70" x2="800" y2="150" />
          <line x1="800" y1="150" x2="960" y2="60" />
          <line x1="800" y1="150" x2="900" y2="290" />
          <line x1="960" y1="60" x2="1130" y2="140" />
          <line x1="900" y1="290" x2="1130" y2="140" />
          <line x1="1130" y1="140" x2="1290" y2="70" />
          <line x1="1130" y1="140" x2="1240" y2="300" />
          <line x1="1290" y1="70" x2="1420" y2="190" />
          <line x1="1240" y1="300" x2="1420" y2="190" />
          <line x1="1240" y1="300" x2="1360" y2="410" />
          <line x1="900" y1="290" x2="1040" y2="380" />
          <line x1="1040" y1="380" x2="1240" y2="300" />
          <line x1="700" y1="330" x2="900" y2="290" />
        </g>
        <path d="M800 150 L900 290 L1130 140 L1290 70" className="hero-pulse" fill="none" />
        <path
          d="M1040 380 L1240 300 L1420 190"
          className="hero-pulse hero-pulse-late"
          fill="none"
        />
        <g fill="#F7D57A">
          <circle cx="640" cy="70" r="2.5" fillOpacity=".7" />
          <circle cx="800" cy="150" r="3.5" />
          <circle cx="960" cy="60" r="3" />
          <circle cx="900" cy="290" r="3.5" />
          <circle cx="1130" cy="140" r="5" />
          <circle cx="1290" cy="70" r="3" />
          <circle cx="1240" cy="300" r="4" />
          <circle cx="1420" cy="190" r="3" />
          <circle cx="1360" cy="410" r="2.5" />
          <circle cx="1040" cy="380" r="3" />
          <circle cx="700" cy="330" r="2.5" fillOpacity=".7" />
        </g>
        <circle
          cx="1130"
          cy="140"
          r="14"
          fill="none"
          stroke="#F2C14E"
          strokeOpacity=".45"
          className="hero-ring"
        />
        <circle cx="1240" cy="300" r="11" fill="none" stroke="#F2C14E" strokeOpacity=".3" />
      </svg>
    </>
  );
}
