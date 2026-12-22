import type { Metadata } from 'next';
import { bestCheckInDay } from '@/modules/check-in/best-day';
import Link from 'next/link';

import { AutoRefresh } from '@/components/AutoRefresh';
import { getData } from '@/data';
import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { shortDepartment } from '@/lib/departments';
import { formatShortDate, resolveEventNow } from '@/lib/time';
import { UndoAllButton } from '@/modules/check-in/components/UndoAllButton';
import { UndoCheckInButton } from '@/modules/check-in/components/UndoCheckInButton';
import {
  arrivalRate,
  checkInDays,
  resolveCheckInDay,
  sortByOutstanding,
} from '@/modules/check-in/logic';
import { cardClass } from '@/components/ui/classes';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { FoldCard } from '@/components/admin/FoldCard';
import { eventIsOver } from '@/lib/event-over';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Headcount' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | null {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value[0] ?? null;
  return null;
}

/** "14:32" in the event's own time zone. */
function arrivalClock(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));
}

export default async function HeadcountPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin('/admin/headcount');

  const config = getEventConfig();
  const params = await searchParams;
  const over = eventIsOver();
  const now = resolveEventNow({ timezone: config.event.timezone });
  const days = checkInDays(config);
  // A tab picked stays; otherwise today, or Day 1 when nobody is scanned today.
  const asked = first(params.day);
  const day = asked
    ? resolveCheckInDay(days, now, asked)
    : await bestCheckInDay(days, resolveCheckInDay(days, now));

  if (!day) return <p className="text-ink">This event has no days set up yet.</p>;

  const data = getData();
  const [headcount, arrived, missing] = await Promise.all([
    data.checkIns.headcount(day.id),
    data.checkIns.listByDay(day.id),
    data.checkIns.listMissing(day.id),
  ]);

  const rate = arrivalRate(headcount.arrived, headcount.expected);
  const departments = sortByOutstanding(headcount.byDepartment);
  const newestFirst = [...arrived].reverse();

  return (
    <div className="space-y-5">
      {/* Other desks are checking people in too, so keep this fresh. */}
      <AutoRefresh intervalMs={10_000} />

      <AdminPageHeader title="Headcount">
        {day.label}, {formatShortDate(day.date, config.event.timezone)}
      </AdminPageHeader>

      {days.length > 1 ? (
        <nav aria-label="Choose a day">
          <ul className="flex flex-wrap gap-2">
            {days.map((option) => (
              <li key={option.id}>
                <Link
                  href={`/admin/headcount?day=${option.id}`}
                  aria-current={option.id === day.id ? 'page' : undefined}
                  className={[
                    'block rounded-lg border px-3 py-2 text-sm no-underline',
                    option.id === day.id
                      ? 'border-primary bg-primary font-bold text-on-primary'
                      : 'border-line bg-surface font-semibold text-ink',
                  ].join(' ')}
                >
                  {option.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      <section className={cardClass()}>
        <p className="text-5xl font-bold tabular-nums leading-none text-ink">
          {rate.arrived}
          <span className="text-3xl font-normal text-ink-soft"> / {rate.expected}</span>
        </p>
        <p className="mt-1 text-ink-soft">
          {rate.percent}% arrived, {rate.remaining} {over ? 'did not check in' : 'still to come'}.
          Everyone on the list, secretariat included.
        </p>
        <div
          className="mt-3 h-3 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuenow={rate.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Arrivals so far"
        >
          <div className="h-full rounded-full bg-primary" style={{ width: `${rate.percent}%` }} />
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold text-ink">By department</h2>
        <p className="mb-2 text-sm text-ink-soft">
          {over
            ? 'The departments missing most people are first.'
            : 'Whoever is furthest behind is at the top.'}
        </p>
        <ul className="stagger grid grid-cols-2 gap-2 lg:grid-cols-3 xl:grid-cols-4">
          {departments.map((row) => {
            const departmentRate = arrivalRate(row.arrived, row.expected);
            return (
              <li key={row.department} className={cardClass('p-3')}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold text-ink" title={row.department}>
                    {shortDepartment(config, row.department)}
                  </span>
                  <span className="shrink-0 tabular-nums text-ink-soft">
                    {row.arrived} / {row.expected}
                  </span>
                </div>
                <div
                  className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted"
                  role="progressbar"
                  aria-valuenow={departmentRate.percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${shortDepartment(config, row.department)} arrivals`}
                >
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${departmentRate.percent}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold text-ink">
          {over ? 'Did not check in' : 'Not yet arrived'}{' '}
          <span className="font-normal text-ink-soft">({missing.length})</span>
        </h2>
        {missing.length === 0 ? (
          <p className="rounded-lg border border-success bg-success/10 p-4 font-semibold text-ink">
            Everyone is in.
          </p>
        ) : (
          <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {missing.map((person) => (
              <li
                key={person.id}
                className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2"
              >
                <span className="font-semibold text-ink">{person.name}</span>
                <span className="text-sm text-ink-soft">
                  {shortDepartment(config, person.department)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <FoldCard
        title={`Arrived (${newestFirst.length})`}
        note="Newest first, with the time and the desk"
        open={!over}
        className="space-y-3"
      >
        {newestFirst.length === 0 ? (
          <p className={cardClass('text-ink-soft')}>Nobody has checked in yet.</p>
        ) : (
          <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {newestFirst.map((row) => (
              <li
                key={row.id}
                className={cardClass('flex flex-wrap items-center justify-between gap-2 p-3')}
              >
                <div className="min-w-0 flex-1 basis-48">
                  <p className="font-semibold text-ink">{row.attendee.name}</p>
                  <p className="text-sm text-ink-soft">
                    {shortDepartment(config, row.attendee.department)} /{' '}
                    {arrivalClock(row.at, config.event.timezone)} /{' '}
                    {row.method === 'manual' ? 'by name' : 'scanned'} at {row.byOperator || 'desk'}
                  </p>
                </div>
                <UndoCheckInButton
                  attendeeId={row.attendeeId}
                  dayId={day.id}
                  name={row.attendee.name}
                />
              </li>
            ))}
          </ul>
        )}
        {over ? null : (
          <UndoAllButton
            days={days.map((d) => ({ id: d.id, label: d.label }))}
            currentDayId={day.id}
          />
        )}
      </FoldCard>
    </div>
  );
}
