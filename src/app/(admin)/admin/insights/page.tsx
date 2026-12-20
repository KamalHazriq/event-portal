import type { Metadata } from 'next';
import Link from 'next/link';

import { AutoRefresh } from '@/components/AutoRefresh';
import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { formatClock, formatShortDate, resolveEventNow } from '@/lib/time';
import { checkInDays } from '@/modules/check-in/logic';
import { loadInsightsInput, loadReliability, loadUsage } from '@/modules/insights/load';
import { rankByRating } from '@/modules/insights/usage';
import {
  buildAlerts,
  engagementBySession,
  eventPhase,
  phonesTakingPart,
  type AlertTone,
} from '@/modules/insights/logic';
import { buttonClass, cardClass } from '@/components/ui/classes';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Insights' };

const TONE: Record<AlertTone, { label: string; mark: string; className: string }> = {
  act: { label: 'To do', mark: '!', className: 'border-warning bg-warning/10' },
  note: { label: 'Worth a look', mark: 'i', className: 'border-line bg-surface' },
  good: { label: 'Going well', mark: '✓', className: 'border-success/60 bg-success/10' },
};

export default async function InsightsPage() {
  await requireAdmin('/admin/insights');
  const config = getEventConfig();
  const tz = config.event.timezone;
  const now = resolveEventNow({ timezone: tz });
  const input = await loadInsightsInput(config, now);
  const [usage, reliability] = await Promise.all([loadUsage(config, input), loadReliability()]);

  const phase = eventPhase(config, now);
  const alerts = buildAlerts(input);
  const days = checkInDays(config);
  const guests = input.attendees.filter((a) => !a.isSecretariat);
  const guestIds = new Set(guests.map((g) => g.id));
  const cameAny = new Set(
    input.checkIns.filter((c) => guestIds.has(c.attendeeId)).map((c) => c.attendeeId),
  ).size;
  const engagement = engagementBySession(input);
  const ranked = rankByRating(engagement);
  const sessions = engagement
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  const phaseLabel =
    phase === 'before'
      ? 'Before the event'
      : phase === 'after'
        ? 'After the event'
        : `During the event, ${formatShortDate(now.date, tz)}`;

  // Who came each day: guests only, each person once a day.
  const perDay = days.map((d) => {
    const ids = new Set(
      input.checkIns
        .filter((c) => c.dayId === d.id && guestIds.has(c.attendeeId))
        .map((c) => c.attendeeId),
    );
    return { id: d.id, label: d.label, date: d.date, came: ids.size };
  });

  const stats = [
    { label: 'Guests on the list', value: guests.length },
    { label: 'Came at least one day', value: cameAny },
    { label: 'Phones taking part', value: phonesTakingPart(input) },
    { label: 'Linked for points', value: input.links.length },
    { label: 'Alerts on', value: input.alertPhones ?? 0 },
    { label: 'Photos shared', value: input.photos.length },
    { label: 'Comments', value: input.comments.length },
    { label: 'Feedback answers', value: input.feedback.length },
  ];

  return (
    <div className="space-y-6">
      <AutoRefresh intervalMs={60_000} />
      <AdminPageHeader title="Insights">
        {phaseLabel}. Simple rules on the live numbers (no AI); each line says why. Refreshes every
        minute.
      </AdminPageHeader>

      <section aria-labelledby="attention">
        <h2 id="attention" className="mb-2 text-lg font-bold text-ink">
          Needs attention
        </h2>
        {alerts.length === 0 ? (
          <p className={cardClass('text-ink-soft')}>Nothing to flag right now.</p>
        ) : (
          <ul className="space-y-2">
            {alerts.map((alert) => {
              const tone = TONE[alert.tone];
              return (
                <li
                  key={alert.text}
                  className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 ${tone.className}`}
                >
                  <span
                    aria-hidden="true"
                    className="grid size-7 shrink-0 place-items-center rounded-full border border-line bg-bg text-sm font-bold text-ink"
                  >
                    {tone.mark}
                  </span>
                  <p className="min-w-0 grow basis-48 text-ink">
                    <span className="font-bold">{tone.label}: </span>
                    {alert.text}
                  </p>
                  {alert.href ? (
                    <Link href={alert.href} className={buttonClass('secondary', 'sm', 'shrink-0')}>
                      {alert.action ?? 'Open'}
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-label="Attendance each day">
        <p className="mb-2 text-sm text-ink-soft">
          Guests only: the secretariat are left out here. The Desk and Headcount count everyone.
        </p>
        <ul className="grid gap-2 sm:grid-cols-3">
          {perDay.map((d) => {
            const percent = guests.length ? Math.round((d.came / guests.length) * 100) : 0;
            return (
              <li key={d.id} className={cardClass()}>
                <p className="text-sm font-semibold text-ink-soft">
                  {d.label}, {formatShortDate(d.date, tz)}
                </p>
                <p className="mt-1 text-3xl font-bold tabular-nums leading-none text-ink">
                  {d.came}
                  <span className="text-lg font-normal text-ink-soft">
                    {' '}
                    of {guests.length} guests
                  </span>
                </p>
                <div
                  className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted"
                  role="progressbar"
                  aria-valuenow={percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${d.label} attendance`}
                >
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <p className="mt-1 text-xs text-ink-soft">{percent}% of guests</p>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-label="The numbers">
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
          {stats.map((s) => (
            <li key={s.label} className={cardClass('p-3')}>
              <p className="text-3xl font-bold tabular-nums leading-none text-ink">{s.value}</p>
              <p className="mt-1 text-sm text-ink-soft">{s.label}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="usage">
        <h2 id="usage" className="mb-1 text-lg font-bold text-ink">
          Usage at a glance
        </h2>
        <p className="mb-2 text-sm text-ink-soft">
          Guests only. &quot;Took part&quot; means they did at least one thing in the app: feedback,
          a comment, a poll, a photo or a like.
        </p>
        <ul className="grid gap-2 sm:grid-cols-3">
          {[
            { label: 'On the guest list', value: usage.guests, of: null },
            { label: 'Signed in on a phone', value: usage.signedIn, of: usage.guests },
            { label: 'Took part in the app', value: usage.tookPart, of: usage.guests },
          ].map((s) => (
            <li key={s.label} className={cardClass()}>
              <p className="text-3xl font-bold tabular-nums leading-none text-ink">
                {s.value}
                {s.of ? (
                  <span className="text-lg font-normal text-ink-soft">
                    {' '}
                    ({percentOf(s.value, s.of)}%)
                  </span>
                ) : null}
              </p>
              <p className="mt-1 text-sm text-ink-soft">{s.label}</p>
            </li>
          ))}
        </ul>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <div className={cardClass()}>
            <h3 className="font-semibold text-ink">What guests used</h3>
            <p className="text-xs text-ink-soft">People who did each at least once</p>
            <ul className="mt-3 space-y-3">
              {usage.features.map((f) => (
                <ShareBar key={f.kind} label={f.label} value={f.people} of={usage.guests} />
              ))}
            </ul>
          </div>
          <div className={cardClass()}>
            <h3 className="font-semibold text-ink">Active in the app each day</h3>
            <p className="text-xs text-ink-soft">Guests who did at least one thing that day</p>
            <ul className="mt-3 space-y-3">
              {usage.perDay.map((d) => (
                <ShareBar
                  key={d.id}
                  label={`${d.label}, ${formatShortDate(d.date, tz)}`}
                  value={d.people}
                  of={usage.guests}
                />
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section aria-labelledby="reliability">
        <h2 id="reliability" className="mb-1 text-lg font-bold text-ink">
          Reliability
        </h2>
        <p className="mb-2 text-sm text-ink-soft">
          What ran by itself. Server errors count what the portal kept (the latest kinds, and only
          since the log was last cleared on the Overview page); Google Cloud keeps every one.
        </p>
        <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {[
            { label: 'Talk reminders sent by themselves', value: reliability.talkReminders },
            { label: 'Feedback reminders sent', value: reliability.feedbackNudges },
            { label: 'Phones with alerts on', value: reliability.alertPhones },
            { label: 'Server errors kept in the log', value: reliability.serverErrors },
          ].map((s) => (
            <li key={s.label} className={cardClass('p-3')}>
              <p className="text-3xl font-bold tabular-nums leading-none text-ink">{s.value}</p>
              <p className="mt-1 text-sm text-ink-soft">{s.label}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="ranked">
        <h2 id="ranked" className="mb-1 text-lg font-bold text-ink">
          Sessions ranked by rating
        </h2>
        <p className="mb-2 text-sm text-ink-soft">
          Best first. Sessions with fewer than 3 ratings come last, since one or two ratings say
          little.
        </p>
        {ranked.length === 0 ? (
          <p className={cardClass('text-ink-soft')}>No ratings yet.</p>
        ) : (
          <div
            role="region"
            aria-labelledby="ranked"
            tabIndex={0}
            className="relative overflow-x-auto rounded-xl border border-line bg-surface"
          >
            <table className="w-full min-w-[34rem] text-left text-sm tabular-nums">
              <thead className="text-ink-soft">
                <tr>
                  <th className="p-3 text-center font-semibold">#</th>
                  <th className="p-3 font-semibold">Session</th>
                  <th className="p-3 text-right font-semibold">Average</th>
                  <th className="p-3 text-right font-semibold">Ratings</th>
                  <th className="p-3 text-right font-semibold">Comments</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((s, i) => (
                  <tr key={s.sessionId} className="border-t border-line text-ink">
                    <td className="p-3 text-center text-ink-soft">{i + 1}</td>
                    <td className="p-3">
                      <span className="font-semibold">{s.title}</span>
                      <span className="block text-ink-soft">
                        {s.dayLabel}, {formatClock(s.start)}
                      </span>
                    </td>
                    <td className="p-3 text-right font-semibold">{s.average.toFixed(1)} ★</td>
                    <td className="p-3 text-right">
                      {s.ratings}
                      {s.ratings < 3 ? (
                        <span className="block text-xs text-ink-soft">few</span>
                      ) : null}
                    </td>
                    <td className="p-3 text-right">{s.comments}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="sessions">
        <h2 id="sessions" className="mb-2 text-lg font-bold text-ink">
          Liveliest sessions
        </h2>
        {sessions.length === 0 ? (
          <p className={cardClass('text-ink-soft')}>No reactions, comments or ratings yet.</p>
        ) : (
          // Scrolls sideways on a phone, so it can be reached and scrolled with the keyboard.
          <div
            role="region"
            aria-labelledby="sessions"
            tabIndex={0}
            className="relative overflow-x-auto rounded-xl border border-line bg-surface"
          >
            <table className="w-full min-w-[34rem] text-left text-sm tabular-nums">
              <thead className="text-ink-soft">
                <tr>
                  <th className="p-3 font-semibold">Session</th>
                  <th className="p-3 text-right font-semibold">Phones reacted</th>
                  <th className="p-3 text-right font-semibold">Comments</th>
                  <th className="p-3 text-right font-semibold">Ratings</th>
                  <th className="p-3 text-right font-semibold">Average</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.sessionId} className="border-t border-line text-ink">
                    <td className="p-3">
                      <span className="font-semibold">{s.title}</span>
                      <span className="block text-ink-soft">
                        {s.dayLabel}, {formatClock(s.start)}
                      </span>
                    </td>
                    <td className="p-3 text-right">{s.reactors}</td>
                    <td className="p-3 text-right">{s.comments}</td>
                    <td className="p-3 text-right">{s.ratings}</td>
                    <td className="p-3 text-right">{s.average === null ? '' : `${s.average} ★`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function percentOf(value: number, of: number): number {
  return of > 0 ? Math.round((value / of) * 100) : 0;
}

/** One labelled bar: how many of the guests, as a number and a share. */
function ShareBar({ label, value, of }: { label: string; value: number; of: number }) {
  const percent = percentOf(value, of);
  return (
    <li>
      <p className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-ink">{label}</span>
        <span className="shrink-0 tabular-nums text-ink">
          <span className="font-bold">{value}</span>{' '}
          <span className="text-ink-soft">({percent}%)</span>
        </span>
      </p>
      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
      </div>
    </li>
  );
}
