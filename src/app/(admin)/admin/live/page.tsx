import type { Metadata } from 'next';
import Link from 'next/link';

import { AutoRefresh } from '@/components/AutoRefresh';
import { getData } from '@/data';
import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { formatClock, formatTimeRange, resolveEventNow } from '@/lib/time';
import { questionsChannel, readBackupMode } from '@/modules/backup/server';
import { setLiveSession } from '@/modules/admin/actions';
import { liveChoices, minutesOnFor } from '@/modules/admin/live-control';
import { manualPin, scheduleDelayMinutes } from '@/lib/schedule-delay-state';
import { CountdownClock } from '@/modules/admin/components/CountdownClock';
import {
  minutesLeftInSession,
  resolveSurprise,
  runningState,
  runningStateLabel,
  SURPRISE_KEYS,
  surpriseInstant,
} from '@/modules/admin/logic';
import { arrivalRate, resolveCheckInDay } from '@/modules/check-in/logic';
import { buildAgenda, findNowAndNext } from '@/modules/schedule/logic';
import { after } from 'next/server';
import { runFeedbackNudges } from '@/modules/announce/nudges';
import { buttonClass, cardClass } from '@/components/ui/classes';
import { dispatchDuePolls } from '@/modules/backup/poll-schedule-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Live control' };

/**
 * The page the MC keeps open during a session.
 *
 * One screen with what is on now, what is next, how full the room is, and
 * the countdown control. Polls and Q&A are on Slido for this event, so this
 * hands over the link rather than pretending to run them.
 */
export default async function LiveControlPage() {
  await requireAdmin('/admin/live');

  const config = getEventConfig();
  const now = resolveEventNow({ timezone: config.event.timezone });
  // Also sends any due feedback reminders, after the page has answered.
  after(() => runFeedbackNudges(now).catch(() => 0));
  // Polls set to open by themselves, in case the big screen is not on yet.
  after(() => dispatchDuePolls().catch(() => 0));
  const agenda = buildAgenda(config);
  const nowAndNext = findNowAndNext(agenda, now);

  const data = getData();
  const backupOn = await readBackupMode();
  const day = resolveCheckInDay(config.days, now);

  const [headcount, enabled, targetAt, label] = await Promise.all([
    day ? data.checkIns.headcount(day.id) : Promise.resolve(null),
    data.settings.get(SURPRISE_KEYS.enabled),
    data.settings.get(SURPRISE_KEYS.targetAt),
    data.settings.get(SURPRISE_KEYS.label),
  ]);

  const surprise = resolveSurprise(config, { enabled, targetAt, label });
  const instant = surpriseInstant(surprise, config.event.timezone);
  const rate = headcount ? arrivalRate(headcount.arrived, headcount.expected) : null;

  const live = nowAndNext.live[0];
  const minutesLeft = live ? minutesLeftInSession(live, now) : null;
  const state = live ? runningState(minutesLeft, live.endMinutes - live.startMinutes) : null;

  const slido = live?.slidoLink ?? null;
  const delay = scheduleDelayMinutes();
  // The real time, ignoring manual mode: what the printed agenda suggests.
  const realNow = resolveEventNow({ timezone: config.event.timezone, at: new Date() });
  const storedPin = manualPin();
  const pin = storedPin && storedPin.date === realNow.date ? storedPin : null;
  const choices = liveChoices(agenda.sessions, realNow, pin?.sessionId ?? null);
  const suggestionDiffers = !!choices.byClock && choices.byClock.id !== choices.current?.id;
  // In manual mode, how long the session has really been on.
  const onFor = pin ? minutesOnFor(pin.at) : null;

  return (
    // Two columns from a wide laptop up: the session on the left, the room
    // and the controls on the right.
    <div className="grid gap-5 xl:grid-cols-2 xl:items-start">
      {/* The clock moves, so this page must not go stale behind the MC. */}
      <AutoRefresh intervalMs={20_000} />

      <header className="flex flex-wrap items-baseline justify-between gap-2 xl:col-span-2">
        <h1 className="text-2xl font-bold text-ink">Live control</h1>
        <p className="text-sm text-ink-soft">
          Event time{' '}
          {formatClock(
            `${String(Math.floor(now.minutes / 60)).padStart(2, '0')}:${String(now.minutes % 60).padStart(2, '0')}`,
          )}
        </p>
      </header>

      {/* ------------------------------------------------ what is on now */}
      <section aria-labelledby="on-now-control" className={cardClass('space-y-4 xl:col-span-2')}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="on-now-control" className="text-lg font-bold text-ink">
            What is on now
          </h2>
          <p
            className={[
              'rounded-full px-3 py-1 text-sm font-bold',
              pin ? 'bg-primary/10 text-primary' : 'bg-success/15 text-success',
            ].join(' ')}
          >
            {pin ? 'Manual: you choose' : 'Automatic: follows the printed times'}
          </p>
        </div>
        <p className="text-sm text-ink-soft">
          {pin
            ? 'It stays on until you pick another, however long it runs. Happening now, the big screen, reactions and feedback reminders all follow.'
            : 'Press Next or pick a session to take over. It then stays on until you move it, so a talk that runs late is no problem.'}
        </p>

        {/* The agenda only suggests. */}
        {choices.today.length > 0 ? (
          <div
            className={[
              'rounded-lg border p-3',
              suggestionDiffers ? 'border-accent bg-accent/10' : 'border-line bg-muted',
            ].join(' ')}
          >
            {choices.byClock ? (
              <p className="text-ink">
                <span className="text-sm text-ink-soft">By the printed times it should be </span>
                <strong>{choices.byClock.title}</strong>{' '}
                <span className="text-sm text-ink-soft">
                  ({formatTimeRange(choices.byClock.start, choices.byClock.end)})
                </span>
              </p>
            ) : choices.byClockNext ? (
              <p className="text-ink">
                <span className="text-sm text-ink-soft">By the printed times: a gap. Next is </span>
                <strong>{choices.byClockNext.title}</strong>{' '}
                <span className="text-sm text-ink-soft">
                  at {formatClock(choices.byClockNext.start)}
                </span>
              </p>
            ) : (
              <p className="text-sm text-ink-soft">Nothing more on the printed agenda today.</p>
            )}
            {suggestionDiffers && choices.byClock ? (
              <form action={setLiveSession} className="mt-2">
                <input type="hidden" name="sessionId" value={choices.byClock.id} />
                <button type="submit" className={buttonClass('secondary', 'md', 'border-accent')}>
                  Put it on now
                </button>
              </form>
            ) : choices.byClock ? (
              <p className="mt-1 text-sm font-semibold text-success">✓ That is what is on.</p>
            ) : null}
          </div>
        ) : null}

        {choices.today.length === 0 ? (
          <p className="text-ink-soft">No sessions today.</p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <form action={setLiveSession}>
                <input type="hidden" name="sessionId" value={choices.previous?.id ?? ''} />
                <button
                  type="submit"
                  disabled={!choices.previous}
                  className="cue-button flex min-h-16 w-full items-center gap-3 rounded-xl border-2 border-line px-3 text-left text-ink disabled:cursor-not-allowed"
                >
                  <span className="min-w-0">
                    <span className="block text-sm text-ink-soft">Back to previous</span>
                    <span className="block font-bold leading-tight break-words">
                      {choices.previous?.title ?? 'None'}
                    </span>
                  </span>
                </button>
              </form>
              <form action={setLiveSession}>
                <input type="hidden" name="sessionId" value={choices.next?.id ?? ''} />
                <button
                  type="submit"
                  disabled={!choices.next}
                  className={buttonClass(
                    'primary',
                    'lg',
                    'cue-button flex min-h-16 w-full justify-start rounded-xl border-2 border-primary px-3 text-left',
                  )}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-normal">Start next</span>
                    <span className="block leading-tight break-words">
                      {choices.next?.title ?? 'None'}
                    </span>
                  </span>
                </button>
              </form>
            </div>

            <details className="rounded-lg border border-line">
              <summary className="flex min-h-11 cursor-pointer items-center px-3 font-semibold text-ink">
                Pick any session today
              </summary>
              <ul className="divide-y divide-line border-t border-line">
                {choices.today.map((session) => {
                  const isOn = session.id === choices.current?.id;
                  return (
                    <li key={session.id}>
                      <form action={setLiveSession}>
                        <input type="hidden" name="sessionId" value={session.id} />
                        <button
                          type="submit"
                          aria-current={isOn ? 'true' : undefined}
                          className="pressable flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted"
                        >
                          <span className="w-20 shrink-0 font-mono text-sm text-ink-soft">
                            {formatClock(session.start)}
                          </span>
                          <span className="min-w-0 flex-1 break-words text-ink">
                            {session.title}
                          </span>
                          {isOn ? (
                            <span className="shrink-0 text-sm font-bold text-success">On now</span>
                          ) : null}
                        </button>
                      </form>
                    </li>
                  );
                })}
              </ul>
            </details>
          </>
        )}

        {pin && !choices.next ? (
          <p className="text-sm font-semibold text-ink">
            This is the last session today. When it ends, press Back to automatic: its feedback
            reminder goes out, and the portal moves on to what comes next.
          </p>
        ) : null}
        {pin || delay !== 0 ? (
          <form action={setLiveSession}>
            <input type="hidden" name="mode" value="auto" />
            <button type="submit" className={buttonClass('secondary', 'md')}>
              Back to automatic (printed times)
            </button>
          </form>
        ) : null}
      </section>

      {/* ---------------------------------------------------------- now */}
      <section
        className={[
          'rounded-xl border-2 p-4',
          state === 'wrapping-up' || state === 'over'
            ? 'border-live bg-live/10'
            : live
              ? 'border-success bg-surface'
              : 'border-line bg-surface',
        ].join(' ')}
      >
        <h2 className="text-sm font-bold uppercase tracking-wide text-ink-soft">On now</h2>

        {live ? (
          <>
            <p className="mt-1 text-2xl font-bold leading-tight text-ink">{live.title}</p>
            <p className="mt-0.5 font-mono text-sm text-ink-soft">
              {formatTimeRange(live.start, live.end)}
              {live.room ? ` / ${live.room}` : ''}
            </p>

            {onFor !== null && pin ? (
              <p className="mt-2 text-lg font-bold text-ink">
                On for {onFor} {onFor === 1 ? 'minute' : 'minutes'}
                <span className="ml-2 font-normal text-ink-soft">
                  {onFor > pin.end - pin.start
                    ? `${onFor - (pin.end - pin.start)} min over its printed length`
                    : `of ${pin.end - pin.start} printed`}
                </span>
              </p>
            ) : (
              <p className="mt-2 text-lg font-bold text-ink">
                {state ? runningStateLabel(state) : ''}
                {minutesLeft !== null ? (
                  <span className="ml-2 font-normal text-ink-soft">
                    {minutesLeft} {minutesLeft === 1 ? 'minute' : 'minutes'} left
                  </span>
                ) : null}
              </p>
            )}

            {nowAndNext.live.length > 1 ? (
              <p className="mt-2 text-sm text-ink-soft">
                Also running:{' '}
                {nowAndNext.live
                  .slice(1)
                  .map((s) => s.title)
                  .join(', ')}
              </p>
            ) : null}
          </>
        ) : (
          <p className="mt-1 text-ink-soft">Nothing is running right now.</p>
        )}
      </section>

      {/* --------------------------------------------------------- next */}
      {nowAndNext.next ? (
        <section className={cardClass()}>
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-soft">Next</h2>
          <p className="mt-1 text-lg font-bold leading-tight text-ink">{nowAndNext.next.title}</p>
          <p className="mt-0.5 font-mono text-sm text-ink-soft">
            {formatTimeRange(nowAndNext.next.start, nowAndNext.next.end)}
            {nowAndNext.next.room ? ` / ${nowAndNext.next.room}` : ''}
          </p>
          {nowAndNext.minutesUntilNext !== null ? (
            <p className="mt-1 text-sm font-semibold text-ink">
              Starts in {nowAndNext.minutesUntilNext}{' '}
              {nowAndNext.minutesUntilNext === 1 ? 'minute' : 'minutes'}
            </p>
          ) : null}
        </section>
      ) : null}

      {/* ----------------------------------------------------- headcount */}
      {rate && day ? (
        <section className={cardClass()}>
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wide text-ink-soft">
                In the room, {day.label}
              </h2>
              <p className="text-3xl font-bold tabular-nums leading-none text-ink">
                {rate.arrived}
                <span className="text-xl font-normal text-ink-soft"> / {rate.expected}</span>
              </p>
            </div>
            <Link href="/admin/headcount" className="shrink-0 text-sm font-semibold text-primary">
              Full headcount
            </Link>
          </div>
          <div
            className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuenow={rate.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Arrivals so far"
          >
            <div className="h-full rounded-full bg-primary" style={{ width: `${rate.percent}%` }} />
          </div>
        </section>
      ) : null}

      {/* --------------------------------------------- polls and questions */}
      {slido ? (
        <section className="rounded-xl border border-line bg-muted p-4">
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-soft">
            Polls and questions
          </h2>
          <p className="mt-1 text-sm text-ink">
            This session runs on Slido. Open it on the laptop driving the screen.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            {slido.eventUrl ? (
              <a
                href={slido.eventUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClass('primary', 'md')}
              >
                {slido.label}
              </a>
            ) : null}
            {slido.eventCode ? (
              <span className="font-mono font-bold text-ink">{slido.eventCode}</span>
            ) : null}
          </div>
          <p className="mt-3 text-sm text-ink-soft">
            {questionsChannel() === 'portal' ? (
              <>
                Questions and polls are in the portal; Slido is the backup. Attendees are using{' '}
                <strong className="text-ink">{backupOn ? 'the portal' : 'Slido'}</strong>. Switch on
                the{' '}
                <Link href="/admin/qa" className="font-semibold text-primary">
                  Q&A
                </Link>{' '}
                or{' '}
                <Link href="/admin/polls" className="font-semibold text-primary">
                  polls
                </Link>{' '}
                page.
              </>
            ) : (
              <>
                If Slido is down, switch to the portal&apos;s own{' '}
                <Link href="/admin/qa" className="font-semibold text-primary">
                  Q&A
                </Link>{' '}
                and{' '}
                <Link href="/admin/polls" className="font-semibold text-primary">
                  polls
                </Link>
                . Backup mode is {backupOn ? 'on' : 'off'}.
              </>
            )}
          </p>
        </section>
      ) : null}

      {/* -------------------------------------------------- the countdown */}
      <section className={cardClass()}>
        <h2 className="text-sm font-bold uppercase tracking-wide text-ink-soft">
          Surprise countdown
        </h2>
        {surprise.enabled && instant ? (
          <div className="mt-1">
            <p className="text-ink">{surprise.label}</p>
            <p className="text-3xl font-bold leading-tight text-ink">
              <CountdownClock targetMs={instant.getTime()} />
            </p>
          </div>
        ) : (
          <p className="mt-1 text-ink-soft">Off.</p>
        )}
        <p className="mt-3 text-sm text-ink-soft">
          Start it, change it and put it on the projector from{' '}
          <Link href="/admin/big-screen" className="font-semibold text-primary">
            Stage control
          </Link>
          , next to the other controls for the screen.
        </p>
      </section>

      <nav aria-label="Other admin pages" className="flex flex-wrap gap-2 xl:col-span-2">
        {[
          { href: '/admin/desk', label: 'Desk' },
          { href: '/admin/headcount', label: 'Headcount' },
          { href: '/admin/feedback', label: 'Feedback' },
          { href: '/admin/big-screen', label: 'Stage control' },
          { href: '/admin/lucky-draw', label: 'Lucky draw' },
        ].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="card-hover pressable rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink no-underline"
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
