/**
 * The four projector views. Server components: the page re-renders them on
 * every poll, so they need no JavaScript of their own except the countdown.
 *
 * Sized in viewport units so they fill a 1920 x 1080 projector and still read
 * from the back of a ballroom, and scale down sensibly on a laptop preview.
 * Every colour comes from the theme tokens.
 */
import { ScrollAnywhere } from './ScrollAnywhere';
import { Icon } from '@/components/icons';
import { QrCode } from '@/components/QrCode';

import { LuckyDrawSpinner } from '@/modules/lucky-draw/components/LuckyDrawSpinner';
import type { PollKind } from '@/data/types';
import { PhotoWall } from '@/modules/photos/components/PhotoWall';
import { AnimatedPeople } from './AnimatedLeaderboard';
import { RollingNumber } from './RollingNumber';
import type { PhotoLayout } from '@/modules/photos/logic';
import { PollResultsView } from '@/modules/polls/components/PollResultsView';
import type { PollResults } from '@/modules/polls/logic';

import { commentStarter } from '@/modules/talk/logic';
import { arrivalMilestone, type ArrivalCard } from '../logic';
import { CountdownDigits } from './CountdownDigits';

const LABEL =
  'text-[clamp(0.9rem,1.5vw,1.8rem)] font-bold uppercase tracking-label-wide text-ink-soft';

/* ---------------------------------------------------------------- welcome */

export function WelcomeView({
  accessCode = null,
  name,
  tagline,
  dates,
  venue,
  portalUrl,
  logoPath,
}: {
  name: string;
  tagline: string;
  dates: string;
  venue: string;
  portalUrl: string;
  logoPath: string | null;
  /** The event code, when the portal asks for one: shown under the QR for anyone who cannot scan. */
  accessCode?: string | null;
}) {
  return (
    <div className="screen-fade grid h-full grid-cols-1 items-center gap-[4vw] md:grid-cols-[1fr_auto]">
      <div className="min-w-0">
        {logoPath ? (
          // A plain img: the logo is a small local SVG and needs no optimiser.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoPath} alt="" className="mb-[4vh] h-auto w-[min(42vw,40rem)]" />
        ) : null}
        <h1 className="text-[clamp(2.5rem,6.5vw,9rem)] font-bold leading-[1.02] tracking-tight text-ink">
          {name}
        </h1>
        {tagline ? (
          <p className="mt-[2vh] text-[clamp(1.2rem,2.6vw,3.5rem)] leading-tight text-accent">
            {tagline}
          </p>
        ) : null}
        <p className="mt-[4vh] text-[clamp(1rem,1.8vw,2.4rem)] text-ink-soft">
          {dates}
          {venue ? ` / ${venue}` : ''}
        </p>
      </div>

      <div className="flex flex-col items-center">
        <div className="rounded-[1.5vw] bg-white p-[1.2vw] shadow-2xl">
          <QrCode
            value={portalUrl}
            label="QR code that opens the event portal"
            className="block size-[clamp(10rem,26vw,34rem)]"
          />
        </div>
        <p className="mt-[2vh] text-center text-[clamp(1.1rem,2.2vw,3rem)] font-bold text-ink">
          Scan to access the portal
        </p>
        {accessCode ? (
          <p className="mt-[1vh] text-center text-[clamp(1rem,1.8vw,2.4rem)] text-ink-soft">
            Code:{' '}
            <span className="rounded-[0.6vw] bg-surface px-[1vw] py-[0.4vh] font-mono font-bold tracking-wide text-ink">
              {accessCode}
            </span>
          </p>
        ) : null}
        <p className="mt-[1vh] text-center text-[clamp(0.8rem,1.3vw,1.8rem)] text-accent">
          Then tap “Turn on alerts” for live updates
        </p>
      </div>
    </div>
  );
}

/* --------------------------------------------------------- now and next */

export type ScreenSession = {
  id: string;
  title: string;
  room: string;
  /** "2:30 pm". */
  start: string;
  end: string;
  speakers: string;
};

export function NowNextView({
  live,
  minutesLeft,
  next,
  minutesUntilNext,
  nextIsLaterDay,
  nextDayLabel,
  afterEventEnds,
}: {
  live: ScreenSession[];
  minutesLeft: number | null;
  next: ScreenSession | null;
  minutesUntilNext: number | null;
  nextIsLaterDay: boolean;
  nextDayLabel: string;
  afterEventEnds: boolean;
}) {
  if (live.length === 0 && !next) {
    return (
      <div className="screen-fade flex h-full flex-col items-center justify-center text-center">
        <p className="text-[clamp(2.5rem,6vw,8rem)] font-bold text-ink">
          {afterEventEnds ? 'Thank you for coming' : 'Nothing scheduled'}
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col justify-center gap-[5vh]">
      {live.length > 0 ? (
        <section key={live.map((s) => s.id).join()} className="screen-fade">
          <p className={LABEL}>
            <span className="live-dot mr-[0.6vw] inline-block size-[1vw] rounded-full bg-live align-middle" />
            On now
          </p>
          <div className={live.length > 1 ? 'mt-[2vh] grid grid-cols-3 gap-[2vw]' : 'mt-[1vh]'}>
            {live.map((s) => (
              <div key={s.id} className="min-w-0">
                <p
                  className={[
                    'font-bold leading-[1.05] tracking-tight text-ink',
                    live.length > 1
                      ? 'text-[clamp(1.5rem,3vw,4rem)]'
                      : 'text-[clamp(2.5rem,5.5vw,8rem)]',
                  ].join(' ')}
                >
                  {s.title}
                </p>
                <p className="mt-[1vh] text-[clamp(1rem,1.9vw,2.6rem)] text-ink-soft">
                  {[s.room, s.speakers].filter(Boolean).join(' / ')}
                </p>
                {live.length > 1 ? (
                  <p className="mt-[0.5vh] text-[clamp(1rem,1.6vw,2.2rem)] text-ink">
                    Until {s.end}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
          {live.length === 1 ? (
            <p className="mt-[2vh] text-[clamp(1.2rem,2.4vw,3.2rem)] text-ink">
              Until {live[0]?.end}
              {minutesLeft !== null ? (
                <span className="ml-[1.5vw] font-bold tabular-nums text-accent">
                  {minutesLeft} min left
                </span>
              ) : null}
            </p>
          ) : null}
        </section>
      ) : null}

      {next ? (
        <section
          key={next.id}
          className={[
            'screen-fade',
            live.length > 0 ? 'border-t-[0.3vh] border-line pt-[4vh]' : '',
          ].join(' ')}
        >
          <p className={LABEL}>{nextIsLaterDay ? nextDayLabel : 'Next'}</p>
          <p
            className={[
              'mt-[1vh] font-bold leading-[1.05] text-ink',
              live.length > 0
                ? 'text-[clamp(1.8rem,3.6vw,5rem)]'
                : 'text-[clamp(2.5rem,5.5vw,8rem)]',
            ].join(' ')}
          >
            {next.title}
          </p>
          <p className="mt-[1vh] text-[clamp(1.1rem,2.2vw,3rem)] text-ink-soft">
            {next.start}
            {next.room ? ` / ${next.room}` : ''}
            {minutesUntilNext !== null && minutesUntilNext > 0 ? (
              <span className="ml-[1.5vw] font-bold tabular-nums text-accent">
                in {minutesUntilNext} min
              </span>
            ) : null}
          </p>
        </section>
      ) : null}
    </div>
  );
}

/* --------------------------------------------------------------- arrivals */

export function ArrivalsView({
  arrived,
  expected,
  percent,
  dayLabel,
  cards,
  hideNames,
}: {
  arrived: number;
  expected: number;
  percent: number;
  dayLabel: string;
  cards: ArrivalCard[];
  hideNames: boolean;
}) {
  const milestone = arrivalMilestone(percent);
  const [newest, ...earlier] = cards;

  const counter = (
    <div className={`relative ${hideNames ? 'text-center' : ''}`}>
      <p className={LABEL}>Arrived, {dayLabel}</p>
      <p className="relative mt-[2vh] font-bold leading-none tabular-nums">
        <span className="inline-block text-[clamp(5rem,15vw,20rem)] text-ink">
          <RollingNumber value={arrived} />
        </span>
        <span className="text-[clamp(2rem,5vw,7rem)] text-ink-soft"> / {expected}</span>
      </p>
      <div
        className="mt-[3vh] h-[1.2vh] w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Arrivals so far"
      >
        <div
          className="screen-bar arrivals-bar h-full rounded-full"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="mt-[1.2vh] flex justify-between gap-[2vw] text-[clamp(0.9rem,1.4vw,2rem)] text-ink-soft">
        <span>{percent}% here</span>
      </p>
      {milestone ? (
        <p
          key={milestone.at}
          className="milestone mt-[2vh] inline-block rounded-full bg-accent px-[1.6vw] py-[0.8vh] text-[clamp(1rem,2vw,2.8rem)] font-bold text-canvas"
        >
          {milestone.text}
        </p>
      ) : null}
    </div>
  );

  if (hideNames) {
    return (
      <div className="relative h-full">
        <div className="relative mx-auto flex h-full w-[70vw] flex-col justify-center">
          {counter}
        </div>
      </div>
    );
  }

  // The feed only rolls once there are more names than the column holds, so
  // a handful of arrivals stand still and are never repeated.
  const scroll = earlier.length >= 10;
  const loop = earlier;
  const feedCard = (card: ArrivalCard, copy: string) => (
    <li
      key={`${copy}-${card.key}`}
      className="arrivals-row flex items-baseline justify-between gap-[1.5vw] px-[0.4vw] py-[1.6vh]"
    >
      <span className="min-w-0 truncate text-[clamp(1rem,1.8vw,2.6rem)] font-semibold text-ink">
        {card.name}
      </span>
      <span className="shrink-0 text-[clamp(0.8rem,1.2vw,1.7rem)] font-semibold tracking-wider text-ink-soft">
        {card.department}
      </span>
    </li>
  );

  return (
    <div className="relative h-full">
      <div className="relative grid h-full grid-cols-[1fr_1fr] grid-rows-[minmax(0,1fr)] items-center gap-[5vw]">
        <div className="flex flex-col gap-[4vh]">
          {counter}
          {newest ? (
            // Keyed by the newest check in, so each arrival pops in.
            <div key={newest.key} className="arrivals-spotlight rounded-[1vw] px-[2vw] py-[2.2vh]">
              <p className="text-[clamp(0.8rem,1.2vw,1.7rem)] font-semibold tracking-label-wide text-accent uppercase">
                Just arrived
              </p>
              <p className="mt-[0.6vh] text-[clamp(1.6rem,3.2vw,4.6rem)] font-bold leading-tight text-ink [text-wrap:balance]">
                Welcome, {newest.name}
              </p>
              <p className="mt-[0.4vh] text-[clamp(1rem,1.6vw,2.3rem)] font-semibold tracking-wider text-ink-soft">
                {newest.department}
              </p>
            </div>
          ) : (
            <p className="text-[clamp(1.2rem,2.2vw,3rem)] text-ink-soft">
              Welcome cards appear here as people check in.
            </p>
          )}
        </div>

        <div
          className="arrivals-feed relative h-full min-h-0 self-stretch overflow-hidden"
          role="region"
          aria-label="Arrived earlier"
        >
          {earlier.length > 0 ? (
            <div
              key={newest?.key}
              className={scroll ? 'arrivals-roll' : ''}
              style={scroll ? { animationDuration: `${loop.length * 3}s` } : undefined}
            >
              <ul>{loop.map((c, i) => feedCard(c, `a${i}`))}</ul>
              {scroll ? (
                <ul aria-hidden="true">{loop.map((c, i) => feedCard(c, `b${i}`))}</ul>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- countdown */

export function CountdownView({ label, targetMs }: { label: string; targetMs: number | null }) {
  return (
    <div className="screen-fade flex h-full flex-col items-center justify-center text-center">
      <p className="text-[clamp(1.5rem,3.4vw,4.5rem)] font-bold text-accent">{label}</p>
      {targetMs !== null ? (
        <CountdownDigits
          targetMs={targetMs}
          className="mt-[2vh] block font-bold leading-none tabular-nums tracking-tight text-ink"
        />
      ) : (
        <p className="mt-[2vh] text-[clamp(2rem,4vw,5rem)] text-ink-soft">Stay tuned</p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------- lucky draw */

export function LuckyDrawView({
  latest,
  spinNames,
  inHat,
}: {
  latest: {
    drawId: string;
    prize: string;
    drawnAtMs: number;
    winners: { key: string; name: string; department: string }[];
  } | null;
  spinNames: string[];
  inHat: number;
}) {
  if (!latest) {
    return (
      <div className="screen-fade flex h-full flex-col items-center justify-center text-center">
        <p className="text-[clamp(2.5rem,7vw,10rem)] font-bold text-ink">Lucky draw</p>
        <p className="mt-[2vh] text-[clamp(1.2rem,2.6vw,3.5rem)] text-ink-soft">
          {inHat} {inHat === 1 ? 'name' : 'names'} in the hat
        </p>
      </div>
    );
  }

  return (
    // Keyed by draw, so a new draw mounts a fresh spinner.
    <LuckyDrawSpinner
      key={latest.drawId}
      prize={latest.prize}
      drawnAtMs={latest.drawnAtMs}
      winners={latest.winners}
      spinNames={[...new Set([...spinNames, ...latest.winners.map((w) => w.name)])]}
    />
  );
}

/* ------------------------------------------------------------ name picker */

export function NamePickerView({
  latest,
  spinNames,
}: {
  latest: {
    id: string;
    title: string;
    atMs: number;
    /** Confetti and sound, or a quiet reveal. */
    fun: boolean;
    people: { key: string; name: string; department: string }[];
  } | null;
  spinNames: string[];
}) {
  if (!latest) {
    return (
      <div className="screen-fade flex h-full flex-col items-center justify-center text-center">
        <p className="text-[clamp(2.5rem,7vw,10rem)] font-bold text-ink">Who&apos;s next?</p>
        <p className="mt-[2vh] text-[clamp(1.2rem,2.6vw,3.5rem)] text-ink-soft">
          The name picker chooses at random
        </p>
      </div>
    );
  }
  return (
    <LuckyDrawSpinner
      key={latest.id}
      prize={latest.title}
      heading="Who's next?"
      calm={!latest.fun}
      drawnAtMs={latest.atMs}
      winners={latest.people}
      spinNames={[...new Set([...spinNames, ...latest.people.map((p) => p.name)])]}
    />
  );
}

/* ----------------------------------------------------------------- photos */

export function PhotosView({
  slides,
  shareUrl,
  layout,
  dayLabel,
  byLabel,
}: {
  slides: { id: string; caption: string; by?: string }[];
  shareUrl: string;
  layout: PhotoLayout;
  dayLabel?: string;
  /** "Our Leaders": the Top layout shows only the chosen leaders' photos. */
  byLabel?: string;
}) {
  const empty = byLabel ? (
    <div className="screen-fade grid h-full place-items-center text-center">
      <p className="text-[clamp(1.6rem,3.4vw,4.8rem)] font-bold text-ink">
        No liked photos from {byLabel} yet
      </p>
    </div>
  ) : (
    <div className="screen-fade grid h-full items-center gap-[4vw] md:grid-cols-[1fr_auto]">
      <div>
        <p className="text-[clamp(2.5rem,6vw,9rem)] font-bold leading-[1.05] text-ink">
          Share your photos
        </p>
        <p className="mt-[2vh] text-[clamp(1.2rem,2.4vw,3.2rem)] text-ink-soft">
          Scan, pick a photo, and it appears here.
        </p>
      </div>
      <div className="rounded-[1.5vw] bg-white p-[1.2vw]">
        <QrCode
          value={shareUrl}
          label="QR code that opens the photo sharing page"
          className="block size-[clamp(9rem,22vw,28rem)]"
        />
      </div>
    </div>
  );
  return (
    // A new layout, day or Leaders choice starts the wall afresh: what it shows
    // then is not "new", so only photos sent after that pop up.
    <PhotoWall
      key={`${layout}|${dayLabel ?? ''}|${byLabel ?? ''}`}
      slides={slides}
      layout={layout}
      empty={empty}
      dayLabel={dayLabel}
      byLabel={byLabel}
    />
  );
}

/* -------------------------------------------------------------- questions */

function ScanTile({ url, label, caption }: { url: string; label: string; caption: string }) {
  return (
    <div className="flex shrink-0 flex-col items-center">
      <div className="rounded-[1.2vw] bg-white p-[1vw]">
        <QrCode value={url} label={label} className="block size-[clamp(7rem,16vw,22rem)]" />
      </div>
      <p className="mt-[1.5vh] text-center text-[clamp(0.9rem,1.5vw,2rem)] font-bold text-ink">
        {caption}
      </p>
    </div>
  );
}

/**
 * A small QR in the top right corner, so the comments themselves get the
 * screen. The title keeps clear of it (see the padding on the headings).
 */
function CornerScan({ url, label, caption }: { url: string; label: string; caption: string }) {
  return (
    <div className="absolute top-0 right-0 z-10 flex flex-col items-center">
      <div className="rounded-[0.8vw] bg-white p-[0.6vw]">
        <QrCode value={url} label={label} className="block size-[clamp(4.5rem,8vw,11rem)]" />
      </div>
      <p className="mt-[0.8vh] max-w-[11vw] text-center text-[clamp(0.8rem,1.25vw,3rem)] leading-tight font-bold text-ink">
        {caption}
      </p>
    </div>
  );
}

export function QuestionsView({
  sessionTitle,
  askUrl,
  questions,
}: {
  sessionTitle: string;
  askUrl: string;
  questions: { id: string; text: string; name: string; votes: number; pinned: boolean }[];
}) {
  return (
    <div className="relative h-full">
      <div className="min-w-0 pr-[12vw]">
        <p className={LABEL}>Your questions</p>
        <p className="mt-[0.5vh] truncate text-[clamp(1rem,1.8vw,2.4rem)] text-ink-soft">
          {sessionTitle}
        </p>
        {questions.length === 0 ? (
          <p className="mt-[4vh] text-[clamp(2rem,4.5vw,6rem)] font-bold leading-tight text-ink">
            Scan to ask the first question
          </p>
        ) : (
          <ol className="mt-[3vh] space-y-[1.8vh]">
            {questions.map((q) => (
              <li
                key={q.id}
                className={[
                  'screen-arrive flex items-center gap-[2vw] rounded-[1vw] border bg-surface px-[2vw] py-[1.6vh]',
                  q.pinned ? 'border-[0.3vh] border-primary' : 'border-line',
                ].join(' ')}
              >
                <span className="w-[5vw] shrink-0 text-center text-[clamp(1.4rem,3vw,4rem)] font-bold tabular-nums text-accent">
                  {q.votes}
                </span>
                <span className="min-w-0">
                  <span className="line-clamp-2 text-[clamp(1.1rem,2.1vw,2.9rem)] font-bold leading-tight text-ink">
                    {q.text}
                  </span>
                  <span className="mt-[0.4vh] block text-[clamp(0.8rem,1.2vw,1.7rem)] text-ink-soft">
                    {q.name || 'Anonymous'}
                    {q.pinned ? ' / Being answered now' : ''}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
      <CornerScan
        url={askUrl}
        label="QR code that opens the questions page"
        caption="Scan to ask or vote"
      />
    </div>
  );
}

/* ------------------------------------------------------------------- poll */

export function PollView({
  poll,
  voteUrl,
  slido = null,
}: {
  /** Set while Slido runs the polls: the screen sends the room there. */
  slido?: { url: string | null; code: string | null } | null;
  poll: {
    question: string;
    kind: PollKind;
    open: boolean;
    revealed: boolean;
    results: PollResults;
  } | null;
  voteUrl: string;
}) {
  if (!poll && slido) {
    return (
      <div className="screen-fade grid h-full grid-cols-[1fr_auto] items-center gap-[4vw]">
        <div>
          <p className="text-[clamp(1rem,1.6vw,2rem)] font-bold uppercase tracking-label-wide text-ink-soft">
            Polls today
          </p>
          <p className="mt-[2vh] text-[clamp(2.5rem,6vw,9rem)] font-bold leading-tight text-ink">
            Vote on Slido
          </p>
          {slido.code ? (
            <p className="mt-[2vh] text-[clamp(1.6rem,3.4vw,5rem)] text-ink">
              Code <span className="font-mono font-bold text-accent">{slido.code}</span>
            </p>
          ) : null}
        </div>
        {slido.url ? (
          <QrCode
            value={slido.url}
            label="Scan to open Slido"
            className="block size-[clamp(10rem,22vw,30rem)]"
          />
        ) : null}
      </div>
    );
  }

  if (!poll) {
    return (
      <div className="screen-fade flex h-full flex-col items-center justify-center text-center">
        <p className="text-[clamp(2.5rem,6vw,9rem)] font-bold text-ink">The next poll is coming</p>
      </div>
    );
  }

  return (
    <div
      className={
        poll.open
          ? 'grid h-full grid-cols-[1fr_auto] items-center gap-[4vw]'
          : 'flex h-full items-center'
      }
    >
      <div className="min-w-0 flex-1">
        <p className={LABEL}>{poll.open ? 'Poll open' : 'Poll results'}</p>
        <p className="mt-[1vh] text-[clamp(1.6rem,3.6vw,5rem)] font-bold leading-[1.08] text-ink">
          {poll.question}
        </p>
        <div className="mt-[4vh]">
          {poll.revealed ? (
            <PollResultsView kind={poll.kind} results={poll.results} size="screen" />
          ) : (
            <p className="text-[clamp(3rem,9vw,12rem)] font-bold leading-none tabular-nums text-ink">
              {poll.results.voters}
              <span className="ml-[1.5vw] text-[clamp(1.2rem,2.6vw,3.5rem)] font-normal text-ink-soft">
                {poll.results.voters === 1 ? 'answer so far' : 'answers so far'}
              </span>
            </p>
          )}
        </div>
      </div>
      {poll.open ? (
        <ScanTile url={voteUrl} label="QR code that opens the poll" caption="Scan to answer" />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------ leaderboard */

export function LeaderboardView({
  people,
}: {
  people: { id: string; rank: number; name: string; department: string; points: number }[];
  joinUrl?: string;
}) {
  return (
    <div className="screen-fade relative h-full">
      <section className="flex h-full min-h-0 flex-col">
        <h2 className="text-[clamp(1.4rem,2.6vw,3.6rem)] font-bold text-ink">Leaderboard</h2>
        {people.length === 0 ? (
          <p className="mt-[2vh] text-[clamp(1.1rem,2vw,2.8rem)] text-ink-soft">
            No points yet. Take part to earn points.
          </p>
        ) : (
          // The top eight fill the screen; the person at the laptop scrolls down for
          // the rest with the mouse wheel or the arrow keys, also in full screen.
          <div
            id="screen-leaderboard"
            tabIndex={0}
            aria-label="Leaderboard. Scroll to see more."
            className="relative min-h-0 flex-1 overflow-y-auto pb-[2vh] pr-[0.8vw] [scrollbar-width:thin]"
          >
            <AnimatedPeople people={people} />
          </div>
        )}
      </section>
      <ScrollAnywhere targetId="screen-leaderboard" />
    </div>
  );
}

/* --------------------------------------------------------------- feedback */

export function FeedbackQrView({
  title,
  context,
  url,
  whole,
}: {
  title: string;
  context: string;
  url: string;
  /** True for the whole-summit form. */
  whole: boolean;
}) {
  return (
    <div className="screen-fade grid h-full grid-cols-1 items-center gap-[4vw] md:grid-cols-[1fr_auto]">
      <div className="min-w-0">
        <p className={LABEL}>{whole ? 'Tell us about the summit' : 'How was it?'}</p>
        <h2 className="mt-[1.5vh] text-[clamp(2rem,5vw,7rem)] font-bold leading-[1.05] text-ink">
          {title}
        </h2>
        {context ? (
          <p className="mt-[2vh] text-[clamp(1.1rem,2.2vw,3rem)] text-ink-soft">{context}</p>
        ) : null}
        <p className="mt-[4vh] text-[clamp(1rem,2vw,2.6rem)] text-accent">
          Scan, say what you thought, and send it. It takes a minute.
        </p>
      </div>
      <div className="flex flex-col items-center">
        <div className="rounded-[1.5vw] bg-white p-[1.2vw] shadow-2xl">
          <QrCode
            value={url}
            label="QR code that opens the feedback form"
            className="block size-[clamp(10rem,28vw,36rem)]"
          />
        </div>
        <p className="mt-[2vh] text-center text-[clamp(1.1rem,2.2vw,3rem)] font-bold text-ink">
          Scan to give feedback
        </p>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- comments */

/** The quick start a comment opens with, as a small tag: 👍 I like, 💭 I wish, ❓ I wonder. */
function StarterTag({ text, className = '' }: { text: string; className?: string }) {
  const starter = commentStarter(text);
  if (!starter) return null;
  return (
    <span
      className={`inline-flex items-center gap-[0.4vw] rounded-full border border-line bg-muted px-[0.8vw] py-[0.2vh] text-[clamp(0.8rem,1.1vw,1.6rem)] font-semibold text-ink-soft ${className}`}
    >
      <span aria-hidden="true">{starter.emoji}</span>
      {starter.name}
    </span>
  );
}

export function CommentsView({
  sessionTitle,
  comments,
  layout = 'list',
  spotlight = false,
}: {
  sessionTitle: string;
  comments: { id: string; text: string; name: string; likes: number }[];
  /** Kept for callers; the screen no longer shows a QR, since only the speaker faces it. */
  commentUrl: string;
  layout?: 'list' | 'bubbles';
  /** One comment, picked on Stage control, shown large. */
  spotlight?: boolean;
}) {
  const one = spotlight ? comments[0] : undefined;
  if (one) {
    return (
      <div className="screen-fade flex h-full flex-col">
        <p className="text-[clamp(0.9rem,1.4vw,2rem)] font-semibold text-ink-soft">
          {sessionTitle}
        </p>
        <div className="flex min-h-0 flex-1 items-center">
          <figure className="w-full rounded-[1.4vw] border border-line bg-surface px-[3vw] py-[4vh]">
            <StarterTag text={one.text} className="mb-[1vh]" />
            <blockquote className="text-[clamp(1.6rem,3.4vw,4.8rem)] font-bold leading-snug text-ink">
              {one.text}
            </blockquote>
            <figcaption className="mt-[2vh] flex justify-between text-[clamp(1rem,1.8vw,2.4rem)] text-ink-soft">
              <span>{one.name}</span>
              {one.likes > 0 ? (
                <span className="inline-flex items-center gap-[0.4vw] tabular-nums">
                  <Icon name="thumb" className="size-[1em]" /> {one.likes}
                </span>
              ) : null}
            </figcaption>
          </figure>
        </div>
      </div>
    );
  }
  if (layout === 'bubbles') {
    // Bubbles, like a word cloud: the more a comment is liked, the bigger it floats.
    const most = Math.max(1, ...comments.map((c) => c.likes));
    return (
      <div className="screen-fade relative h-full">
        <section className="h-full min-h-0">
          <p className="pr-[12vw] text-[clamp(0.9rem,1.4vw,2rem)] font-semibold text-ink-soft">
            {sessionTitle}
          </p>
          <h2 className="pr-[12vw] text-[clamp(1.6rem,3vw,4.2rem)] font-bold text-ink">
            What people are saying
          </h2>
          {comments.length === 0 ? (
            <p className="mt-[3vh] text-[clamp(1.2rem,2.2vw,3rem)] text-ink-soft">
              No comments yet.
            </p>
          ) : (
            <ul className="bubble-cloud mt-[2vh]">
              {comments.map((c, i) => (
                <li
                  key={c.id}
                  className="bubble"
                  style={
                    {
                      '--grow': 1 + (c.likes / most) * 0.9,
                      '--delay': `${(i * 0.7) % 5}s`,
                      '--hue': `${(i * 47) % 360}`,
                    } as React.CSSProperties
                  }
                >
                  <StarterTag text={c.text} className="mb-[0.6vh] self-start" />
                  <span className="bubble-text">{c.text}</span>
                  <span className="bubble-name">
                    {c.name}
                    {c.likes > 0 ? ` · ${c.likes} ${c.likes === 1 ? 'like' : 'likes'}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    );
  }
  return (
    <div className="screen-fade flex h-full flex-col">
      <section className="flex min-h-0 flex-1 flex-col">
        <p className="pr-[12vw] text-[clamp(0.9rem,1.4vw,2rem)] font-semibold text-ink-soft">
          {sessionTitle}
        </p>
        <h2 className="pr-[12vw] text-[clamp(1.6rem,3vw,4.2rem)] font-bold text-ink">
          What people are saying
        </h2>
        {comments.length === 0 ? (
          <p className="mt-[3vh] text-[clamp(1.2rem,2.2vw,3rem)] text-ink-soft">No comments yet.</p>
        ) : (
          // Long comments can run past the bottom: the person at the laptop
          // scrolls the list with the mouse wheel or the arrow keys, from anywhere.
          <ul
            id="screen-comments"
            tabIndex={0}
            aria-label="Comments. Scroll to read more."
            className="mt-[3vh] min-h-0 flex-1 space-y-[1.6vh] overflow-y-auto pb-[2vh] pr-[0.8vw] [scrollbar-width:thin]"
          >
            {comments.map((c) => (
              <li
                key={c.id}
                className="rounded-[1vw] border border-line bg-surface px-[1.6vw] py-[1.4vh]"
              >
                <StarterTag text={c.text} className="mb-[0.6vh]" />
                <p className="text-[clamp(1.1rem,1.9vw,2.6rem)] font-semibold leading-snug text-ink">
                  {c.text}
                </p>
                <p className="mt-[0.6vh] flex justify-between text-[clamp(0.8rem,1.2vw,1.6rem)] text-ink-soft">
                  <span>{c.name}</span>
                  {/* Only once someone has liked it: a row of zeros is noise. */}
                  {c.likes > 0 ? (
                    <span className="inline-flex items-center gap-[0.4vw] tabular-nums">
                      <Icon name="thumb" className="size-[1em]" /> {c.likes}
                    </span>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <ScrollAnywhere targetId="screen-comments" />
    </div>
  );
}
