import type { Metadata } from 'next';
import Link from 'next/link';

import { AutoRefresh } from '@/components/AutoRefresh';
import { getData } from '@/data';
import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { formatClock, formatTimeRange, resolveEventNow } from '@/lib/time';
import { setLiveSession } from '@/modules/admin/actions';
import { liveChoices, minutesOnFor } from '@/modules/admin/live-control';
import { manualPin, scheduleDelayMinutes } from '@/lib/schedule-delay-state';
import { arrivalRate, resolveCheckInDay } from '@/modules/check-in/logic';
import { buildAgenda, type ResolvedSession } from '@/modules/schedule/logic';
import { after } from 'next/server';
import { runFeedbackNudges } from '@/modules/announce/nudges';
import { buttonClass, cardClass } from '@/components/ui/classes';
import { dispatchDuePolls } from '@/modules/backup/poll-schedule-server';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Live control' };

const GOLD_CARD = 'rounded-xl border border-[#E2A93B]/45 bg-[#E2A93B]/10 p-4';

function clockOf(minutes: number): string {
  const h = String(Math.floor(minutes / 60)).padStart(2, '0');
  const m = String(minutes % 60).padStart(2, '0');
  return formatClock(`${h}:${m}`);
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/** One button that puts a session on now. */
function PutOn({
  session,
  label,
  variant = 'primary',
}: {
  session: ResolvedSession;
  label: string;
  variant?: 'primary' | 'secondary';
}) {
  return (
    <form action={setLiveSession}>
      <input type="hidden" name="sessionId" value={session.id} />
      <button type="submit" className={buttonClass(variant, 'md')}>
        {label}
      </button>
    </form>
  );
}

/**
 * What is on in the room, and the one control the MC needs: move on.
 *
 * By default the portal follows the printed times by itself. When a talk
 * runs late, Hold keeps it on; once the next session is due, a prompt asks
 * whether to start it. Nothing moves on while a session is held.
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

  const data = getData();
  const day = resolveCheckInDay(config.days, now);
  const headcount = day ? await data.checkIns.headcount(day.id) : null;
  const rate = headcount ? arrivalRate(headcount.arrived, headcount.expected) : null;

  const delay = scheduleDelayMinutes();
  // The real time, ignoring manual mode: what the printed agenda suggests.
  const realNow = resolveEventNow({ timezone: config.event.timezone, at: new Date() });
  const storedPin = manualPin();
  const pin = storedPin && storedPin.date === realNow.date ? storedPin : null;
  const choices = liveChoices(agenda.sessions, realNow, pin?.sessionId ?? null);
  const current = choices.current;
  const next = choices.next;

  // How far into the session on now, and how long it has left.
  const length = current ? current.endMinutes - current.startMinutes : 0;
  const onFor = pin
    ? minutesOnFor(pin.at)
    : current
      ? Math.max(0, realNow.minutes - current.startMinutes)
      : 0;
  const left = length - onFor;
  const percent = length > 0 ? Math.min(100, Math.round((onFor / length) * 100)) : 0;

  // Held, and the printed time of the next session has come: ask to move on.
  const nextDue = !!pin && !!next && realNow.minutes >= next.startMinutes;
  const minutesUntilNext = next ? next.startMinutes - realNow.minutes : null;
  const slido = current?.slidoLink ?? null;
  const doneIds = new Set(
    choices.today
      .filter((s) =>
        current ? s.startMinutes < current.startMinutes : s.endMinutes <= realNow.minutes,
      )
      .map((s) => s.id),
  );

  return (
    <div className="space-y-4">
      {/* The clock moves, so this page must not go stale behind the MC. */}
      <AutoRefresh intervalMs={20_000} />

      <AdminPageHeader title="Live control">
        Auto follows the printed times by itself. Press Hold when a talk runs late: it then stays on
        until you press Start next. Happening now on phones, the big screen, reactions and feedback
        reminders all follow this page.
      </AdminPageHeader>

      {/* ------------------------------------------------ on now */}
      <section aria-labelledby="on-now" className={current ? GOLD_CARD : cardClass()}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="on-now" className="text-sm font-bold uppercase tracking-wide text-ink-soft">
            On now · {clockOf(realNow.minutes)}
          </h2>
          <p
            className={[
              'rounded-full px-3 py-1 text-sm font-bold',
              pin ? 'bg-[#E2A93B]/20 text-ink' : 'bg-success/15 text-success',
            ].join(' ')}
          >
            {pin ? 'Held: you move it on' : 'Auto: printed times'}
          </p>
        </div>

        {current ? (
          <>
            <p className="mt-2 text-2xl font-bold leading-tight text-ink">{current.title}</p>
            <p className="mt-0.5 text-sm text-ink-soft">
              {formatTimeRange(current.start, current.end)}
              {current.room ? ` · ${current.room}` : ''}
            </p>
            <div
              className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Time used"
            >
              <div
                className={['h-full rounded-full', left < 0 ? 'bg-live' : 'bg-[#E2A93B]'].join(' ')}
                style={{ width: `${percent}%` }}
              />
            </div>
            <p
              className={['mt-1 text-sm font-semibold', left < 0 ? 'text-live' : 'text-ink'].join(
                ' ',
              )}
            >
              {left >= 0 ? `${plural(left, 'minute')} left` : `${plural(-left, 'minute')} over`}
            </p>
          </>
        ) : (
          <p className="mt-2 text-lg text-ink-soft">
            {choices.today.length === 0
              ? 'No sessions today.'
              : next
                ? 'Nothing on right now.'
                : 'That was the last session today.'}
          </p>
        )}

        {/* The one decision: move on, or hold. */}
        {choices.today.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {next ? <PutOn session={next} label={`Start next: ${next.title}`} /> : null}
            {current && !pin ? (
              <PutOn session={current} label="Hold here" variant="secondary" />
            ) : null}
            {pin || delay !== 0 ? (
              <form action={setLiveSession}>
                <input type="hidden" name="mode" value="auto" />
                <button type="submit" className={buttonClass('secondary', 'md')}>
                  Back to auto
                </button>
              </form>
            ) : null}
          </div>
        ) : null}
        {choices.today.length > 0 ? (
          <p className="mt-2 text-sm text-ink-soft">
            {pin
              ? 'Stays on until you press Start next.'
              : next && minutesUntilNext !== null && minutesUntilNext > 0
                ? `Moves to the next session by itself at ${formatClock(next.start)}.`
                : 'Moves on by itself at the printed times.'}
          </p>
        ) : null}
      </section>

      {/* -------------------------------------- held past the next start */}
      {nextDue && next ? (
        <section role="status" className={GOLD_CARD}>
          <p className="font-bold text-ink">
            {next.title} was due at {formatClock(next.start)}. Start it now?
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <PutOn session={next} label="Yes, start it" />
          </div>
          <p className="mt-2 text-sm text-ink-soft">
            Or keep going: nothing moves until you press.
          </p>
        </section>
      ) : null}

      {/* ------------------------------------------------ the day */}
      {choices.today.length > 0 ? (
        <section aria-labelledby="today" className={cardClass('p-0')}>
          <h2
            id="today"
            className="px-4 pt-4 text-sm font-bold uppercase tracking-wide text-ink-soft"
          >
            Today · tap to put one on
          </h2>
          <ul className="mt-2 divide-y divide-line border-t border-line">
            {choices.today.map((session) => {
              const isOn = session.id === current?.id;
              const isNext = session.id === next?.id;
              const done = doneIds.has(session.id);
              return (
                <li key={session.id}>
                  <form action={setLiveSession}>
                    <input type="hidden" name="sessionId" value={session.id} />
                    <button
                      type="submit"
                      aria-current={isOn ? 'true' : undefined}
                      className={[
                        'pressable flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left hover:bg-muted',
                        isOn ? 'bg-[#E2A93B]/10' : '',
                        done ? 'opacity-60' : '',
                      ].join(' ')}
                    >
                      <span className="w-20 shrink-0 text-sm tabular-nums text-ink-soft">
                        {formatClock(session.start)}
                      </span>
                      <span className="min-w-0 flex-1 break-words text-ink">{session.title}</span>
                      {isOn ? (
                        <span className="shrink-0 rounded-full bg-[#E2A93B]/25 px-2 py-0.5 text-xs font-bold text-ink">
                          On now
                        </span>
                      ) : isNext ? (
                        <span className="shrink-0 text-xs font-bold text-primary">Next</span>
                      ) : done ? (
                        <span className="shrink-0 text-xs text-ink-soft">Done</span>
                      ) : null}
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* ------------------------------------------- room and Slido */}
      <div className="grid gap-4 sm:grid-cols-2">
        {rate && day ? (
          <Link
            href="/admin/headcount"
            className={cardClass('card-hover pressable block text-ink no-underline')}
          >
            <span className="text-sm font-bold uppercase tracking-wide text-ink-soft">
              In the room · {day.label}
            </span>
            <span className="mt-1 block text-3xl font-bold tabular-nums leading-none">
              {rate.arrived}
              <span className="text-xl font-normal text-ink-soft"> / {rate.expected}</span>
            </span>
            <span className="mt-2 block h-2 w-full overflow-hidden rounded-full bg-muted">
              <span
                className="block h-full rounded-full bg-primary"
                style={{ width: `${rate.percent}%` }}
              />
            </span>
          </Link>
        ) : null}
        {slido?.eventUrl ? (
          <div className={cardClass()}>
            <p className="text-sm font-bold uppercase tracking-wide text-ink-soft">Slido</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <a
                href={slido.eventUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClass('primary', 'md')}
              >
                {slido.label}
              </a>
              {slido.eventCode ? (
                <span className="font-mono font-bold text-ink">{slido.eventCode}</span>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
