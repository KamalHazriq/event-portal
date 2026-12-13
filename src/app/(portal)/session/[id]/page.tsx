import { submitFeedback } from '@/modules/feedback/actions';
import { StarRating } from '@/modules/feedback/components/StarRating';
import { readFormSettings } from '@/modules/feedback/settings';
import { FormPending } from '@/components/FormPending';
import { pageNowParam } from '@/lib/test-clock-server';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { getEventConfig } from '@/lib/config';
import { formatClock, formatShortDate, formatTimeRange, resolveEventNow } from '@/lib/time';
import { initials } from '@/lib/text';
import { AutoRefresh } from '@/components/AutoRefresh';
import { NavChevron } from '@/components/NavChevron';
import { getData } from '@/data';
import { currentDeviceId, readBackupMode } from '@/modules/backup/server';
import { AskQuestion } from '@/modules/talk/components/AskQuestion';
import { CommentsWall } from '@/modules/talk/components/CommentsWall';
import { ReactionBar } from '@/modules/talk/components/ReactionBar';
import {
  COMMENT_KEYS,
  commentsNeedApproval,
  isInteractiveSession,
  reactionsOpen,
} from '@/modules/talk/logic';
import { currentPlayer } from '@/modules/points/server';
import { DevTimeNotice } from '@/modules/schedule/components/DevTimeNotice';
import { SlidoButton } from '@/modules/schedule/components/SlidoButton';
import { StatusBadge } from '@/modules/schedule/components/StatusBadge';
import {
  buildAgenda,
  formatMinutesUntil,
  nowLinkSuffix,
  readNowParam,
  sessionStatus,
} from '@/modules/schedule/logic';
import { speakerPhoto } from '@/modules/schedule/speakers';
import { buttonClass, capsLabelClass, cardClass } from '@/components/ui/classes';
import { PageHero } from '@/components/PageHero';
import { Icon } from '@/components/icons';

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const agenda = buildAgenda(getEventConfig());
  const session = agenda.byId.get(id);
  return { title: session?.title ?? 'Session not found' };
}

export default async function SessionPage({ params, searchParams }: PageProps) {
  const config = getEventConfig();
  // Only ask the database when the backup Q&A exists at all, so the static
  // schedule preview (which has no database) never needs one.
  const backupOn = config.features.qa ? await readBackupMode() : false;
  const [{ id }, query] = await Promise.all([params, searchParams]);

  const agenda = buildAgenda(config);
  const session = agenda.byId.get(id);
  if (!session) notFound();

  const now = resolveEventNow({
    timezone: config.event.timezone,
    overrideParam: await pageNowParam(readNowParam(query.now)),
  });

  const status = sessionStatus(session, now);
  // How far along it is, or how soon it starts, for the line under the title.
  const sameDayNow = now.date === session.date;
  const length = Math.max(1, session.endMinutes - session.startMinutes);
  const done = status === 'live' ? (now.minutes - session.startMinutes) / length : 0;
  const minutesLeft = session.endMinutes - now.minutes;
  const startsIn = sameDayNow ? session.startMinutes - now.minutes : null;
  const linkSuffix = nowLinkSuffix(now);
  // Passed back with each reaction and comment, so a test clock agrees.
  const nowParam = now.isOverride ? await pageNowParam(readNowParam(query.now)) : null;
  // A state from asking a question belongs to the questions card, not the comments.
  const state = typeof query.state === 'string' && query.ask !== '1' ? query.state : null;

  const data = getData();
  const deviceId =
    config.features.reactions || config.features.comments ? await currentDeviceId() : null;
  const [reactionTotals, comments, likedIds, approvalSetting] = await Promise.all([
    config.features.reactions ? data.reactions.totals(session.id) : null,
    config.features.comments ? data.comments.listBySession(session.id) : [],
    config.features.comments && deviceId
      ? data.comments.likedIds(session.id, deviceId)
      : Promise.resolve([] as string[]),
    config.features.comments
      ? data.settings.get(COMMENT_KEYS.approval).catch(() => null)
      : Promise.resolve(null),
  ]);

  // Previous and next on the same day, so you can walk through the programme.
  const sameDay = agenda.days.find((day) => day.id === session.dayId)?.sessions ?? [];
  const position = sameDay.findIndex((item) => item.id === session.id);
  const previous = position > 0 ? sameDay[position - 1] : undefined;
  const following = position >= 0 ? sameDay[position + 1] : undefined;

  // Registration, meals, breaks and free time: nothing to react to or comment on.
  const interactive = isInteractiveSession(session);
  const me =
    interactive && (config.features.comments || config.features.qa) ? await currentPlayer() : null;
  // With the comments card on the page, "Ask a question" sits beside "Write a comment".
  const askInPortal = interactive && backupOn && session.qaEnabled;
  const askState = query.ask === '1' && typeof query.state === 'string' ? query.state : null;
  // Slido (or the backup Q&A) and the reaction buttons, kept together.
  const takePart = (
    <>
      {!interactive ? null : askInPortal ? (
        // Questions in the portal: their own card, with the box right here.
        <AskQuestion sessionId={session.id} signedInAs={me?.name ?? null} state={askState} />
      ) : session.qaEnabled && session.slidoLink ? (
        <SlidoButton slido={session.slidoLink} />
      ) : session.qaEnabled && config.integrations.slido?.enabled ? (
        // The Slido link is not set yet (still a placeholder in the config).
        <section className={cardClass()}>
          <h2 className="text-base font-bold text-ink">Polls and questions</h2>
          <p className="mt-1 text-ink-soft">
            This session uses Slido. The link appears here on the day.
          </p>
        </section>
      ) : null}

      {session.slidesUrl ? (
        <a
          href={session.slidesUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass('secondary', 'md', 'btn-ghost gap-2')}
        >
          {session.slidesLabel || 'Open the slides'}
          <span aria-hidden="true">↗</span>
        </a>
      ) : null}
      {session.posterUrl ? (
        <a
          href={session.posterUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass('secondary', 'md', 'btn-ghost gap-2')}
        >
          View the summary poster
          <span aria-hidden="true">↗</span>
        </a>
      ) : null}
    </>
  );

  // Reactions come first, right under the details: while a talk is on, that is
  // what people open the page for.
  const reactions =
    reactionTotals && interactive ? (
      <ReactionBar
        sessionId={session.id}
        open={reactionsOpen(session, now)}
        initialTotals={reactionTotals}
        nowParam={nowParam}
      />
    ) : null;

  const commentsWall =
    config.features.comments && interactive ? (
      <CommentsWall
        timezone={config.event.timezone}
        sessionId={session.id}
        comments={comments}
        likedIds={likedIds}
        state={state}
        nowParam={nowParam}
        deviceId={deviceId}
        signedInAs={me?.name ?? null}
        needsApproval={commentsNeedApproval(approvalSetting)}
      />
    ) : null;

  // Once it is over, rating it is the main thing left to do, so it moves up.
  // Just the stars, right here: one tap and Send.
  const canRate = config.features.feedback && session.feedbackEnabled && interactive;
  const [rateOpen, rated] = canRate
    ? await Promise.all([
        readFormSettings(session.id)
          .then((s) => s.open)
          .catch(() => false),
        (async () => {
          const device = deviceId ?? (await currentDeviceId());
          return device ? data.feedback.hasSubmitted(session.id, device) : false;
        })(),
      ])
    : [false, false];
  const ratedState = typeof query.rated === 'string' ? query.rated : null;
  const feedback =
    canRate && (rateOpen || rated) ? (
      <section
        id="rate"
        aria-label="Rate this session"
        className="scroll-mt-24 rounded-2xl border border-[#E2A93B]/45 bg-[#E2A93B]/10 px-4 py-3"
      >
        {rated || ratedState === 'thanks' || ratedState === 'duplicate' ? (
          <p role="status" className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Icon name="check" className="size-4 text-success" />
            Thank you. Your rating is in.
          </p>
        ) : !me ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-ink">How was it?</p>
            <Link
              href={`/feedback/${session.id}${linkSuffix}`}
              className={buttonClass('primary', 'sm')}
            >
              Rate this session
            </Link>
          </div>
        ) : (
          <form action={submitFeedback} className="flex flex-wrap items-end gap-3">
            <FormPending label="Sending" />
            <input type="hidden" name="formId" value={session.id} />
            <input type="hidden" name="from" value="session" />
            <StarRating legend="How was it? Tap the stars." compact />
            <button type="submit" className={buttonClass('primary', 'md')}>
              Send
            </button>
            {ratedState && ratedState !== 'thanks' ? (
              <p role="alert" className="w-full text-sm font-semibold text-warning">
                That did not go through. Please pick the stars and try again.
              </p>
            ) : null}
          </form>
        )}
      </section>
    ) : null;

  return (
    <article className="space-y-5">
      <AutoRefresh enabled={!now.isOverride} />

      <PageHero
        title={session.title}
        top={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/agenda?day=${session.dayId}${nowLinkSuffix(now, '&')}`}
              className="nav-pill no-underline"
            >
              <NavChevron dir="back" />
              {session.dayLabel} agenda
            </Link>
            <StatusBadge status={status} />
          </div>
        }
      >
        {/* When, where and who, as gold-edged chips like the Home hero. */}
        <dl className="mt-3 flex flex-wrap gap-2">
          <div className="hero-chip">
            <dt className="sr-only">When</dt>
            <Icon name="calendar" className="size-4" />
            <dd>
              {formatShortDate(session.date, config.event.timezone)},{' '}
              {formatTimeRange(session.start, session.end)}
            </dd>
          </div>
          {/* Every talk is in the same hall, so the room only shows for meals. */}
          {session.room && session.type === 'meal' ? (
            <div className="hero-chip">
              <dt className="sr-only">Where</dt>
              <Icon name="pin" className="size-4" />
              <dd>{session.room}</dd>
            </div>
          ) : null}
        </dl>
        {status === 'live' ? (
          <div className="mt-3 max-w-sm">
            <p className="text-sm font-semibold text-white">
              {minutesLeft <= 1 ? 'Ending now' : `${minutesLeft} minutes left`}, ends at{' '}
              {formatClock(session.end)}
            </p>
            <span
              aria-hidden="true"
              className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/20"
            >
              <span
                className="block h-full rounded-full bg-[#E2A93B]"
                style={{ width: `${Math.round(Math.min(1, Math.max(0, done)) * 100)}%` }}
              />
            </span>
          </div>
        ) : startsIn !== null && startsIn > 0 && startsIn <= 180 ? (
          <p className="mt-3 text-sm font-semibold text-white">
            Starts {formatMinutesUntil(startsIn)}
          </p>
        ) : null}
      </PageHero>
      {status === 'past' ? feedback : null}
      <DevTimeNotice now={now} timezone={config.event.timezone} />

      {session.image ? (
        // The place, for a meal: the restaurant.
        <figure className="overflow-hidden rounded-2xl border border-line bg-surface">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={session.image}
            alt=""
            decoding="async"
            className="aspect-[16/7] w-full object-cover"
          />
        </figure>
      ) : null}

      {session.description || session.objectives.length > 0 ? (
        <section className="fact-card rounded-2xl border p-4 sm:p-5">
          <h2 className="fact-kicker text-sm font-bold">About this session</h2>
          {session.description ? (
            <p className="mt-1 leading-relaxed text-ink">{session.description}</p>
          ) : null}
          {session.objectives.length > 0 ? (
            <ul className="mt-3 space-y-1.5">
              {session.objectives.map((o) => (
                <li key={o} className="flex gap-2 text-ink">
                  <Icon name="check" className="mt-1 size-4 shrink-0 text-accent" />
                  {o}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {session.speakers.length > 0 ? (
        <section aria-labelledby="speakers-heading" className={cardClass()}>
          <h2 id="speakers-heading" className="text-base font-bold text-ink">
            {session.speakers.length === 1 ? 'Speaker' : 'Speakers'}
          </h2>
          <ul className="mt-3 space-y-3">
            {session.speakers.map((sp) => {
              const photo = sp.mystery ? null : speakerPhoto(sp.photoPath);
              return (
                <li key={sp.id}>
                  <Link
                    href={`/speakers#${sp.id}`}
                    className="group flex items-center gap-3 no-underline"
                  >
                    {photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={photo}
                        alt=""
                        decoding="async"
                        className="size-12 shrink-0 rounded-full border border-line object-cover object-top"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="grid size-12 shrink-0 place-items-center rounded-full bg-primary/15 text-sm font-bold text-primary"
                      >
                        {sp.mystery ? '?' : initials(sp.name)}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ink group-hover:underline">
                        {sp.name}
                      </span>
                      {sp.title || sp.organisation ? (
                        <span className="block text-sm text-ink-soft">
                          {[sp.title, sp.organisation].filter(Boolean).join(', ')}
                        </span>
                      ) : null}
                    </span>
                    <span aria-hidden="true" className="text-lg text-ink-soft">
                      ›
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {reactions}

      {commentsWall}

      {/* Polls, questions and feedback sit at the bottom, smaller: they come after the talk. */}
      {takePart}

      {status === 'past' ? null : feedback}

      <nav
        aria-label="Other sessions this day"
        className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2"
      >
        {previous ? (
          <Link href={`/session/${previous.id}${linkSuffix}`} className="nav-step no-underline">
            <NavChevron dir="back" />
            <span className="min-w-0">
              <span className={capsLabelClass('block text-ink-soft')}>Previous</span>
              <span className="block truncate font-semibold text-ink">{previous.title}</span>
            </span>
          </Link>
        ) : (
          <span className="hidden sm:block" />
        )}
        {following ? (
          <Link
            href={`/session/${following.id}${linkSuffix}`}
            className="nav-step no-underline justify-end text-right"
          >
            <span className="min-w-0">
              <span className={capsLabelClass('block text-ink-soft')}>Next</span>
              <span className="block truncate font-semibold text-ink">{following.title}</span>
            </span>
            <NavChevron dir="next" />
          </Link>
        ) : null}
      </nav>
    </article>
  );
}
