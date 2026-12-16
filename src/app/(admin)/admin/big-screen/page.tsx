import { CuePanel } from '@/modules/stage/components/CuePanel';
import Link from 'next/link';
import { clampNumbersStep, NUMBERS_STEP_NAMES, NUMBERS_STEPS } from '@/modules/big-screen/numbers';
import { SideScreenControl } from '@/modules/side-tv/components/SideScreenControl';
import { readSideTvSettings } from '@/modules/side-tv/server';
import { CountdownPanel } from '@/modules/stage/components/CountdownPanel';
import { DrawPanel } from '@/modules/stage/components/DrawPanel';
import { PickerPanel } from '@/modules/stage/components/PickerPanel';
import { PollPanel } from '@/modules/stage/components/PollPanel';
import { QaPanel } from '@/modules/stage/components/QaPanel';
import { StageKeys } from '@/modules/stage/components/StageKeys';
import { LoopControls } from '@/modules/loop/components/LoopControls';
import {
  buildLoopItems,
  LOOP_COMMAND_KEY,
  LOOP_KEY,
  parseLoop,
  parseLoopCommand,
} from '@/modules/loop/logic';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { requireAdmin } from '@/lib/admin-guard';
import { FIREBASE_HOST } from '@/lib/canonical-host';
import { getEventConfig } from '@/lib/config';
import {
  setPhotoDay,
  setPhotoLayout,
  setPhotoNames,
  showTopPhotos,
} from '@/modules/photos/actions';
import { readFrozenLikes, readPreload } from '@/modules/photos/top-server';
import {
  PHOTO_KEYS,
  PHOTO_LAYOUT_INFO,
  PHOTO_LAYOUTS,
  photoDayOptions,
  PHOTO_DAY_BEFORE,
  photoNamesShown,
  resolveTopCount,
  resolveTopScope,
  resolveLeadersTitle,
  parseIdList,
  TOP_COUNTS,
  resolvePhotoDay,
  resolvePhotoLayout,
} from '@/modules/photos/logic';
import { getData } from '@/data';
import {
  commentScreenControl,
  podiumControl,
  numbersControl,
  setFeedbackTarget,
  setHideNames,
  setScreenCalm,
  setScreenTalk,
  setScreenView,
} from '@/modules/big-screen/actions';
import { buildAgenda } from '@/modules/schedule/logic';
import { AutoRefresh } from '@/components/AutoRefresh';
import { pageNowParam } from '@/lib/test-clock-server';
import { resolveEventNow } from '@/lib/time';
import { suggestScreenView } from '@/modules/big-screen/suggest';
import {
  COMMENT_KEYS,
  commentsNeedApproval,
  isInteractiveSession,
  pickScreenComments,
  resolveCommentLayout,
  SCREEN_COMMENTS,
} from '@/modules/talk/logic';
import { setCommentApproval, setCommentLayout } from '@/modules/talk/actions';
import { ScaledPreview } from '@/modules/big-screen/components/ScaledPreview';
import { loadScreenComments, readScreenSettings } from '@/modules/big-screen/load';
import {
  availableScreenViews,
  clampPodiumStep,
  parsePodiumSize,
  PODIUM_SIZES,
  podiumGroups,
  podiumNextStage,
  SCREEN_KEYS,
  SCREEN_VIEW_INFO,
} from '@/modules/big-screen/logic';
import { localClock } from '@/modules/reports/logic';
import { loadScoreboard } from '@/modules/points/server';
import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { readBackupMode } from '@/modules/backup/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Stage control' };

/** Primary screen (the projector) or Side screen (the TV beside the stage). */
function ScreenTabs({ side }: { side: boolean }) {
  const tab = (active: boolean) =>
    [
      'pressable inline-flex min-h-11 items-center rounded-lg px-4 font-semibold no-underline',
      active ? 'bg-primary text-on-primary' : 'text-ink hover:bg-muted',
    ].join(' ');
  return (
    <nav aria-label="Which screen" className="inline-flex gap-1 rounded-xl border border-line p-1">
      <Link
        href="/admin/big-screen"
        aria-current={side ? undefined : 'page'}
        className={tab(!side)}
      >
        Primary screen
      </Link>
      <Link
        href="/admin/big-screen?screen=side"
        aria-current={side ? 'page' : undefined}
        className={tab(side)}
      >
        Side screen
      </Link>
    </nav>
  );
}

export default async function BigScreenControlPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin('/admin/big-screen');

  const config = getEventConfig();
  if (!config.features.bigScreen) notFound();

  // The side screen has its own tab, laid out like the projector's.
  if ((await searchParams).screen === 'side') {
    return (
      <div className="space-y-5">
        <AutoRefresh intervalMs={30_000} />
        <AdminPageHeader title="Stage control">
          The side screen shows its own views; the projector carries on as it is.
        </AdminPageHeader>
        <ScreenTabs side />
        <SideScreenControl settings={await readSideTvSettings()} />
      </div>
    );
  }

  const settings = await readScreenSettings();
  const views = availableScreenViews(
    config.features,
    config.features.qa ? await readBackupMode().catch(() => false) : false,
  );
  const photoLayout = resolvePhotoLayout(await getData().settings.get(PHOTO_KEYS.layout));
  const loopContent = parseLoop(await getData().settings.get(LOOP_KEY));
  const loopCommand = parseLoopCommand(await getData().settings.get(LOOP_COMMAND_KEY));
  const loopItems = buildLoopItems({ ...loopContent, liveFacts: false });
  const photoDay = resolvePhotoDay(await getData().settings.get(PHOTO_KEYS.day), config.days);
  const photoNames = photoNamesShown(await getData().settings.get(PHOTO_KEYS.names));
  const topCount = resolveTopCount(await getData().settings.get(PHOTO_KEYS.topCount));
  const [topScopeRaw, leadersRaw, leadersTitleRaw, likesFrozen, preloadIds] = config.features
    .photoWall
    ? await Promise.all([
        getData().settings.get(PHOTO_KEYS.topScope),
        getData().settings.get(PHOTO_KEYS.leaders),
        getData().settings.get(PHOTO_KEYS.leadersTitle),
        readFrozenLikes().catch(() => null),
        readPreload().catch(() => []),
      ])
    : [null, null, null, null, []];
  const topScope = resolveTopScope(topScopeRaw);
  const leaderCount = parseIdList(leadersRaw).length;
  const leadersTitle = resolveLeadersTitle(leadersTitleRaw);
  const [chosenRaw, commentLayoutRaw, approvalRaw] = await Promise.all([
    getData().settings.get(COMMENT_KEYS.screenSession),
    getData().settings.get(COMMENT_KEYS.screenLayout),
    getData().settings.get(COMMENT_KEYS.approval),
  ]);
  const talks = buildAgenda(config).sessions.filter((s) => isInteractiveSession(s));
  const chosenTalk = talks.some((t) => t.id === chosenRaw) ? (chosenRaw as string) : 'auto';
  const commentLayout = resolveCommentLayout(commentLayoutRaw);
  const commentsApproval = commentsNeedApproval(approvalRaw);

  if (!config.features.bigScreen) notFound();

  // The podium: places and ties, so the MC knows what they are about to reveal.
  const podiumSize = parsePodiumSize(await getData().settings.get(SCREEN_KEYS.podiumSize));
  const podiumGroupsNow = config.features.leaderboard
    ? podiumGroups((await loadScoreboard({ shared: true })).people, podiumSize)
    : [];
  const podiumStep = clampPodiumStep(
    Number((await getData().settings.get(SCREEN_KEYS.podiumStep)) ?? 0),
    podiumGroupsNow.length,
  );
  const numbersStep = clampNumbersStep(await getData().settings.get(SCREEN_KEYS.numbersStep));
  const feedbackTarget = (await getData().settings.get(SCREEN_KEYS.feedbackTarget)) ?? 'auto';
  const feedbackSessions = buildAgenda(config).sessions.filter(
    (s) => s.feedbackEnabled && !s.hidden,
  );
  const podiumTies = podiumGroupsNow.filter((g) => g.people.length > 1);
  // The next button says which stage comes up: places 4 and below at once, then 3rd, 2nd, 1st.
  const nextLabel = podiumNextStage(podiumGroupsNow, podiumStep).label;

  // A nudge from the clock and the agenda. The device test clock applies here too,
  // so it can be tried before the day.
  const now = resolveEventNow({
    timezone: config.event.timezone,
    overrideParam: await pageNowParam(null),
  });
  const suggestion = suggestScreenView(buildAgenda(config), now, views);
  // The comments on the projector now, so the MC can show one large (or page through bubbles).
  const commentScreen =
    settings.view === 'comments' && config.features.comments
      ? await (async () => {
          const { comments } = await loadScreenComments(now);
          const [pageRaw, spotlightRaw] = await Promise.all([
            getData().settings.get(COMMENT_KEYS.screenPage),
            getData().settings.get(COMMENT_KEYS.screenSpotlight),
          ]);
          return {
            comments,
            list: commentLayout === 'list',
            pick: pickScreenComments(comments, pageRaw, spotlightRaw, commentLayout === 'list'),
          };
        })()
      : null;
  // Who last changed something, so two people on the console see each other.
  const lastEntry = (
    await getData()
      .activity.recent(1)
      .catch(() => [])
  )[0];
  const lastChange = lastEntry
    ? `${lastEntry.action} by ${lastEntry.operator} at ${localClock(lastEntry.at, config.event.timezone)}`
    : null;

  return (
    <div className="space-y-5">
      <AutoRefresh intervalMs={30_000} />
      <StageKeys />
      <AdminPageHeader title="Stage control">
        Runs the projector. Anyone with this page open can change it; the screen follows the last
        press.
      </AdminPageHeader>

      <ScreenTabs side={false} />

      <CuePanel
        current={settings.view}
        available={views}
        suggestion={suggestion}
        lastChange={lastChange}
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
        <section aria-label="Projector preview">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">
            On the projector now: {SCREEN_VIEW_INFO[settings.view].title}
          </h2>
          {/* A new address per view, so the preview reloads at once on a switch. */}
          <ScaledPreview src={`/screen?view=${settings.view}`} />
        </section>

        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {views.map((view, index) => {
            const info = SCREEN_VIEW_INFO[view];
            const active = view === settings.view;
            const suggested = suggestion?.view === view && !active;
            return (
              <li key={view}>
                <form action={setScreenView} className="h-full">
                  <input type="hidden" name="view" value={view} />
                  <button
                    type="submit"
                    aria-pressed={active}
                    title={`${info.description} ${info.whenToUse}.`}
                    data-tile-index={index < 9 ? index + 1 : undefined}
                    className={[
                      'relative block h-full min-h-14 w-full rounded-xl bg-surface px-3 py-2 text-left',
                      active
                        ? 'border-2 border-success'
                        : suggested
                          ? 'border-2 border-accent'
                          : 'border border-line hover:border-primary',
                    ].join(' ')}
                  >
                    <span className="block font-bold leading-tight text-ink">{info.title}</span>
                    <span className="block text-xs font-semibold">
                      {active ? (
                        <span className="text-success">On screen: settings below</span>
                      ) : suggested ? (
                        <span className="text-accent">Suggested now</span>
                      ) : (
                        <span className="text-ink-soft">{info.whenToUse}</span>
                      )}
                    </span>
                    {index < 9 ? (
                      <kbd className="absolute right-2 top-2 rounded border border-line px-1.5 text-xs text-ink-soft">
                        {index + 1}
                      </kbd>
                    ) : null}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Then the settings for what is on screen. */}
      <h2 className="pt-2 text-lg font-bold text-ink">
        Settings: {SCREEN_VIEW_INFO[settings.view].title}
      </h2>
      {settings.view === 'qa' || settings.view === 'comments' ? (
        <section className={cardClass()}>
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-soft">
            {settings.view === 'qa' ? 'Which talk' : 'Comments and reactions'}
          </h2>
          <form action={setScreenTalk} className="mt-2 flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1 text-sm font-semibold text-ink">
              {settings.view === 'qa'
                ? 'The questions on screen are for'
                : 'The comments on screen are for'}
              <select
                name="session"
                defaultValue={chosenTalk}
                className={fieldClass('mt-1 block w-full font-normal')}
              >
                <option value="auto">Automatic: the talk that is on now</option>
                {(settings.view === 'qa' ? talks.filter((t) => t.qaEnabled) : talks).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.dayLabel}, {t.start}: {t.title}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className={buttonClass('primary', 'md')}>
              Use this talk
            </button>
          </form>
          {settings.view === 'comments' ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <form action={setCommentLayout}>
                <input
                  type="hidden"
                  name="layout"
                  value={commentLayout === 'bubbles' ? 'list' : 'bubbles'}
                />
                <button type="submit" className={buttonClass('secondary', 'sm')}>
                  Comments look: {commentLayout === 'bubbles' ? 'bubbles' : 'a list'} (switch to{' '}
                  {commentLayout === 'bubbles' ? 'a list' : 'bubbles'})
                </button>
              </form>
              <form action={setCommentApproval}>
                <input type="hidden" name="mode" value={commentsApproval ? 'off' : 'on'} />
                <button type="submit" className={buttonClass('secondary', 'sm')}>
                  Comments need approval: {commentsApproval ? 'on' : 'off'}
                </button>
              </form>
            </div>
          ) : null}
          {commentScreen ? <CommentScreenPanel {...commentScreen} /> : null}
        </section>
      ) : null}
      {settings.view === 'countdown' ? <CountdownPanel /> : null}
      {settings.view === 'lucky-draw' && config.features.luckyDraw ? <DrawPanel /> : null}
      {settings.view === 'name-picker' ? <PickerPanel /> : null}
      {settings.view === 'qa' && config.features.qa ? <QaPanel /> : null}
      {settings.view === 'poll' && config.features.polls ? <PollPanel /> : null}

      {settings.view === 'loop' ? (
        <LoopControls items={loopItems} manual={loopCommand.manual} />
      ) : null}

      {config.features.feedback && settings.view === 'feedback' ? (
        <section className={cardClass()}>
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-soft">Feedback QR</h2>
          <p className="mt-1 text-sm text-ink-soft">
            A big QR that opens the feedback form. Automatic means the session on now, or the one
            that just finished. The rest of the screen stays the same, only the QR changes.
          </p>
          <form action={setFeedbackTarget} className="mt-3 flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1 text-sm font-semibold text-ink">
              The QR is for
              <select
                name="target"
                defaultValue={feedbackTarget}
                className={fieldClass('mt-1 block w-full')}
              >
                <option value="auto">Automatic: the session now or just finished</option>
                <option value="event">The whole summit</option>
                {feedbackSessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.dayLabel}: {s.title}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className={buttonClass('primary', 'lg')}>
              Show it on the screen
            </button>
          </form>
        </section>
      ) : null}

      {settings.view === 'numbers' ? (
        <section className={cardClass()}>
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-soft">In numbers</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Step {numbersStep + 1} of {NUMBERS_STEPS}: {NUMBERS_STEP_NAMES[numbersStep]}.
            {numbersStep < NUMBERS_STEPS - 1
              ? ` Next shows ${NUMBERS_STEP_NAMES[numbersStep + 1]!.toLowerCase()}.`
              : ' Everything is on the screen.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {[
              ['next', 'Next', 'bg-primary text-on-primary'],
              ['back', 'Back', 'border border-line bg-surface text-ink'],
              ['all', 'Show all', 'border border-line bg-surface text-ink'],
              ['reset', 'Start again', 'border border-line bg-surface text-ink'],
            ].map(([action, label, look]) => (
              <form key={action} action={numbersControl}>
                <input type="hidden" name="action" value={action} />
                <button
                  type="submit"
                  disabled={
                    (action === 'next' && numbersStep >= NUMBERS_STEPS - 1) ||
                    (action === 'back' && numbersStep === 0)
                  }
                  className={`min-h-11 rounded-lg px-4 font-bold disabled:opacity-50 ${look}`}
                >
                  {label}
                </button>
              </form>
            ))}
          </div>
        </section>
      ) : null}

      {config.features.leaderboard ? (
        <section aria-labelledby="vip-ipad" className={cardClass()}>
          <h2 id="vip-ipad" className="text-sm font-bold uppercase tracking-wide text-ink-soft">
            VIP reveal iPad
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Press this on the VIP&apos;s iPad, signed in to the secretariat. It opens the reveal
            button and locks the iPad to it: the secretariat pages ask for the PIN again until
            someone enters it.
          </p>
          {/* A plain link: a prefetch must never lock this device. */}
          <a href="/reveal?lock=1" className={`mt-3 ${buttonClass('primary', 'md')}`}>
            Open and lock this device to the reveal button
          </a>
        </section>
      ) : null}

      {config.features.leaderboard && settings.view === 'podium' ? (
        <section className={cardClass()}>
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-soft">Podium reveal</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Reveals the winners from the bottom up. Pick how many places, then press Reveal on
            stage. Ties share a place.
          </p>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="How many places">
            {PODIUM_SIZES.map((n) => (
              <form key={n} action={podiumControl}>
                <input type="hidden" name="action" value="size" />
                <input type="hidden" name="size" value={n} />
                <button
                  type="submit"
                  aria-pressed={n === podiumSize}
                  className={[
                    'min-h-11 rounded-lg px-4 font-bold',
                    n === podiumSize
                      ? 'bg-primary text-on-primary'
                      : 'border border-line bg-surface text-ink',
                  ].join(' ')}
                >
                  Top {n}
                </button>
              </form>
            ))}
          </div>
          <p className="mt-3 text-sm text-ink">
            {podiumGroupsNow.length === 0
              ? 'Nobody has points yet.'
              : `${podiumStep} of ${podiumGroupsNow.length} places revealed.`}
          </p>
          {podiumTies.length > 0 ? (
            <p className="mt-1 text-sm text-ink-soft">
              Tied:{' '}
              {podiumTies
                .map((g) => `${g.people.length} people share place ${g.rank} (${g.points} points)`)
                .join('; ')}
              . To settle it, spin the Name picker among their names, or let them share the place.
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {[
              ['next', nextLabel, 'bg-primary text-on-primary'],
              ['back', 'Hide last', 'border border-line bg-surface text-ink'],
              ['all', 'Show all', 'border border-line bg-surface text-ink'],
              ['reset', 'Start again', 'border border-line bg-surface text-ink'],
            ].map(([action, label, look]) => (
              <form key={action} action={podiumControl}>
                <input type="hidden" name="action" value={action} />
                <button type="submit" className={`min-h-11 rounded-lg px-4 font-bold ${look}`}>
                  {label}
                </button>
              </form>
            ))}
          </div>
          <p className="mt-2 text-xs text-ink-soft">
            Every button also puts the podium on the projector. Click the projector screen once
            beforehand so the browser allows sound.
          </p>
          <p className="mt-2 text-sm text-ink-soft">
            For a VIP to press: open{' '}
            <Link href="/reveal" className="font-semibold text-primary">
              the reveal button page
            </Link>{' '}
            on an iPad signed in to the secretariat. It shows no names. These buttons still work as
            a backup.
          </p>
        </section>
      ) : null}

      {config.features.photoWall && settings.view === 'photos' ? (
        <section className={cardClass()}>
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-soft">
            Photo wall layout
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            How the Photo wall view shows the approved photos. A new photo always pops up large for
            a few seconds first. Each photo shows how many likes it has.
          </p>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Photos to show">
            {photoDayOptions(config.days).map((option) => (
              <form key={option.id} action={setPhotoDay}>
                <input type="hidden" name="day" value={option.id} />
                <button
                  type="submit"
                  aria-pressed={option.id === photoDay}
                  className={[
                    'min-h-11 rounded-full border px-4 text-sm font-semibold',
                    option.id === photoDay
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-line text-ink hover:border-primary',
                  ].join(' ')}
                >
                  {option.label}
                </button>
              </form>
            ))}
          </div>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {PHOTO_LAYOUTS.map((option) => (
              <li key={option}>
                <form action={setPhotoLayout} className="h-full">
                  <input type="hidden" name="layout" value={option} />
                  <button
                    type="submit"
                    aria-pressed={option === photoLayout}
                    className={[
                      'block h-full min-h-11 w-full rounded-lg border p-3 text-left',
                      option === photoLayout
                        ? 'border-primary bg-primary/10'
                        : 'border-line hover:border-primary',
                    ].join(' ')}
                  >
                    <span className="block font-bold text-ink">
                      {PHOTO_LAYOUT_INFO[option].title}
                      {option === photoLayout ? ' ✓' : ''}
                    </span>
                    <span className="mt-1 block text-sm text-ink-soft">
                      {PHOTO_LAYOUT_INFO[option].description}
                    </span>
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {config.features.photoWall ? (
        <section className={cardClass()} aria-labelledby="top-photos-h">
          <h2 id="top-photos-h" className="text-sm font-bold uppercase tracking-wide text-ink-soft">
            Most liked photos
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Pick how many, then the day: its most liked photos go on the big screen, first place in
            the middle.
            {settings.view === 'photos' && photoLayout === 'top' ? (
              <strong className="text-ink">
                {' '}
                On screen now: Top {topCount}
                {topScope === 'leaders' ? ` by ${leadersTitle}` : ''}.
              </strong>
            ) : null}
          </p>
          <p className="mt-2 text-sm text-ink-soft">
            {likesFrozen
              ? `Likes are frozen with the points, so this ranking stays put. The projector is loading these ${preloadIds.length} photos ahead, so the reveal shows them at once.`
              : 'Tip: freeze the points on Overview before the reveal. The likes freeze too, and the projector loads the top photos ahead.'}
          </p>
          <form action={showTopPhotos} className="mt-3 space-y-3">
            <fieldset>
              <legend className="text-sm font-semibold text-ink">How many</legend>
              <div className="mt-1 flex flex-wrap gap-2">
                {TOP_COUNTS.map((n) => (
                  <label
                    key={n}
                    className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 has-[:checked]:border-primary has-[:checked]:bg-primary/10"
                  >
                    <input
                      type="radio"
                      name="count"
                      value={n}
                      defaultChecked={n === topCount}
                      className="size-4 accent-[var(--c-primary)]"
                    />
                    Top {n}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="text-sm font-semibold text-ink">Whose photos</legend>
              <div className="mt-1 flex flex-wrap gap-2">
                {(
                  [
                    ['all', 'Everyone'],
                    ['leaders', `Leaders only (${leaderCount})`],
                  ] as const
                ).map(([value, label]) => (
                  <label
                    key={value}
                    className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 has-[:checked]:border-primary has-[:checked]:bg-primary/10"
                  >
                    <input
                      type="radio"
                      name="scope"
                      value={value}
                      defaultChecked={value === topScope}
                      className="size-4 accent-[var(--c-primary)]"
                    />
                    {label}
                  </label>
                ))}
              </div>
              <p className="mt-1 text-sm">
                <Link href="/admin/photos/leaders" className="font-semibold text-primary">
                  Choose the leaders
                </Link>{' '}
                <span className="text-ink-soft">
                  (heads, chiefs and others; shown as “by {leadersTitle}”)
                </span>
              </p>
            </fieldset>
            <div className="flex flex-wrap gap-2">
              {photoDayOptions(config.days)
                .filter((option) => option.id !== PHOTO_DAY_BEFORE)
                .map((option) => {
                  const showing =
                    settings.view === 'photos' && photoLayout === 'top' && photoDay === option.id;
                  return (
                    <button
                      key={option.id}
                      type="submit"
                      name="day"
                      value={option.id}
                      aria-pressed={showing}
                      className={buttonClass(showing ? 'primary' : 'secondary', 'md')}
                    >
                      Show {option.id === 'all' ? 'all days' : option.label}
                    </button>
                  );
                })}
            </div>
          </form>
          <div className="mt-4 border-t border-line pt-3">
            <p className="text-ink">
              Names of who shared each photo are{' '}
              <span className="font-bold">{photoNames ? 'shown' : 'hidden'}</span>
              {photoNames
                ? ' on phones and on the big screen.'
                : '. Only the secretariat Photos page shows them.'}
            </p>
            <form action={setPhotoNames} className="mt-2">
              <input type="hidden" name="names" value={photoNames ? 'off' : 'on'} />
              <button type="submit" className={buttonClass('secondary', 'md')}>
                {photoNames ? 'Hide the names' : 'Show the names'}
              </button>
            </form>
          </div>
        </section>
      ) : null}

      <section className={cardClass()}>
        <h2 className="text-sm font-bold uppercase tracking-wide text-ink-soft">Effects</h2>
        <p className="mt-1 text-ink">
          Moving background and hexagon wipe are{' '}
          <span className="font-bold">{settings.calm ? 'off (calm mode)' : 'on'}</span>.
          {settings.calm
            ? ' The screen stands still and views change straight away.'
            : ' If the projector laptop stutters, turn on calm mode.'}
        </p>
        <form action={setScreenCalm} className="mt-3">
          <input type="hidden" name="calm" value={settings.calm ? 'false' : 'true'} />
          <button type="submit" className={buttonClass('secondary', 'md')}>
            {settings.calm ? 'Turn the effects on' : 'Calm mode: turn the effects off'}
          </button>
        </form>
      </section>
      {settings.view === 'arrivals' ? (
        <section className={cardClass()}>
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-soft">Arrivals</h2>
          <p className="mt-1 text-ink">
            Names on the welcome cards are{' '}
            <span className="font-bold">{settings.hideNames ? 'hidden' : 'shown'}</span>.
            {settings.hideNames
              ? ' Only the counter is on screen.'
              : ' Everyone who checks in gets a card.'}
          </p>
          <form action={setHideNames} className="mt-3">
            <input type="hidden" name="hideNames" value={settings.hideNames ? 'false' : 'true'} />
            <button type="submit" className={buttonClass('secondary', 'md')}>
              {settings.hideNames ? 'Show names' : 'Hide names, counter only'}
            </button>
          </form>
        </section>
      ) : null}

      <details className="rounded-xl border border-line bg-muted p-4 text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center font-bold text-ink">
          Setting up the projector
        </summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-ink">
          <li>
            On the laptop plugged into the projector, open{' '}
            <a
              href="/screen"
              target="_blank"
              rel="noopener"
              className="font-mono font-semibold text-primary"
            >
              /screen
            </a>
            .
          </li>
          <li>Sign in with the PIN, using the label screen.</li>
          <li>Press F11 for full screen. Leave it open all day.</li>
        </ol>
        <p className="mt-3 text-ink">
          <span className="font-bold">Shortcut:</span> on /screen, install it as an app from the
          Chrome or Edge menu to get a desktop icon that opens full screen.
        </p>
        <p className="mt-3 text-ink">
          <span className="font-bold">Office laptop shows the site in browser isolation?</span> The
          company web filter does not know powersummit.my yet. On that laptop open{' '}
          <span className="font-mono font-semibold break-all">https://{FIREBASE_HOST}/laptop</span>{' '}
          once. That browser then stays on the Firebase address, which opens normally. Phones are
          not affected.
        </p>
        <p className="mt-3 text-ink">
          <span className="font-bold">One laptop for both?</span> Set the display to Extend (Windows
          key and P), drag a /screen window onto the projector and press F11. Use a private window
          for it to keep the desk names apart.
        </p>
        <p className="mt-3 text-ink-soft">
          A second screen that should always show one thing, such as a monitor by the registration
          desk, can open one view directly:{' '}
          {views.map((view, i) => (
            <span key={view}>
              {i > 0 ? ', ' : ''}
              <a
                href={`/screen/${view}`}
                target="_blank"
                rel="noopener"
                className="font-mono text-primary"
              >
                /screen/{view}
              </a>
            </span>
          ))}
          .
        </p>
      </details>
    </div>
  );
}

/** Next and Back through the projector's comments, and one comment shown large. */
function CommentScreenPanel({
  comments,
  list,
  pick,
}: {
  comments: { id: string; text: string; name: string }[];
  /** The list look shows every comment; the laptop scrolls them. */
  list: boolean;
  pick: ReturnType<typeof pickScreenComments>;
}) {
  const from = pick.page * SCREEN_COMMENTS + 1;
  const to = Math.min(comments.length, from + SCREEN_COMMENTS - 1);
  const shownIds = new Set(pick.shown.map((c) => c.id));
  const control = (action: string, label: string, disabled = false, id?: string) => (
    <form action={commentScreenControl}>
      <input type="hidden" name="action" value={action} />
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <button
        type="submit"
        disabled={disabled}
        className={buttonClass(action === 'show' ? 'secondary' : 'primary', 'sm')}
      >
        {label}
      </button>
    </form>
  );
  return (
    <div className="mt-4 border-t border-line pt-3">
      <h3 className="text-sm font-bold text-ink">On the screen</h3>
      {comments.length === 0 ? (
        <p className="mt-1 text-sm text-ink-soft">No approved comments for this talk yet.</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-ink-soft" aria-live="polite">
            {pick.spotlight
              ? 'One comment, shown large.'
              : list
                ? `All ${comments.length} comments, newest first. Scroll them on the projector laptop with the mouse wheel or the arrow keys.`
                : `Comments ${from} to ${to} of ${comments.length}, newest first.`}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {pick.spotlight ? (
              control('all', 'Back to all comments')
            ) : list ? null : (
              <>
                {control('back', 'Back', pick.page === 0)}
                {control('next', 'Next', pick.page >= pick.pages - 1)}
              </>
            )}
          </div>
          <ul className="mt-3 space-y-2">
            {comments.map((c) => {
              const large = pick.spotlight && shownIds.has(c.id);
              return (
                <li
                  key={c.id}
                  className={[
                    'flex flex-wrap items-start justify-between gap-2 rounded-lg border px-3 py-2',
                    large ? 'border-success' : 'border-line',
                  ].join(' ')}
                >
                  <p className="min-w-0 flex-1 text-sm text-ink">
                    <span className="line-clamp-3">{c.text}</span>
                    <span className="block text-xs text-ink-soft">
                      {c.name}
                      {!pick.spotlight && !list && shownIds.has(c.id) ? ' · on screen now' : ''}
                    </span>
                  </p>
                  {large ? (
                    <span className="text-sm font-semibold text-success">Shown large</span>
                  ) : (
                    control('show', 'Show on screen', false, c.id)
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
