import { pageNowParam } from '@/lib/test-clock-server';
import type { Metadata } from 'next';
import Link from 'next/link';

import { getEventConfig } from '@/lib/config';
import { formatLongDate, resolveEventNow } from '@/lib/time';
import { AutoRefresh } from '@/components/AutoRefresh';
import { AgendaSwitcher } from '@/modules/schedule/components/AgendaSwitcher';
import { DevTimeNotice } from '@/modules/schedule/components/DevTimeNotice';
import { MyAgenda } from '@/modules/schedule/components/MyAgenda';
import { SessionList } from '@/modules/schedule/components/SessionCard';
import {
  buildAgenda,
  nowLinkSuffix,
  readNowParam,
  resolveSelectedDay,
  sessionStatus,
  type ResolvedDay,
} from '@/modules/schedule/logic';
import { cardClass } from '@/components/ui/classes';
import { PageHero } from '@/components/PageHero';
import { unratedSessionIds } from '@/modules/feedback/unrated';
import { POINTS } from '@/modules/points/logic';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Agenda' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function AgendaPage({ searchParams }: { searchParams: SearchParams }) {
  const config = getEventConfig();
  const params = await searchParams;

  const now = resolveEventNow({
    timezone: config.event.timezone,
    overrideParam: await pageNowParam(readNowParam(params.now)),
  });

  const agenda = buildAgenda(config);
  const requestedDay = readNowParam(params.day);
  const mine = requestedDay === 'mine';
  const selectedDay = mine ? null : resolveSelectedDay(agenda, requestedDay, now);
  const tz = config.event.timezone;
  const linkSuffix = nowLinkSuffix(now);

  // Finished talks this person has not rated yet get a gold "Not rated yet" mark.
  const toRate = config.features.feedback
    ? await unratedSessionIds(
        agenda.days.flatMap((d) => d.sessions).filter((s) => sessionStatus(s, now) === 'past'),
      ).catch(() => new Set<string>())
    : new Set<string>();

  /** One day's sessions. Finished ones stay in place, faded, so the day reads in order. */
  const dayPanel = (day: ResolvedDay) => (
    <section>
      {/* The day tabs above already say Day 1, 2, 3: here the date and what to wear. */}
      <h2 className="text-lg font-bold text-ink">{formatLongDate(day.date, tz)}</h2>
      {day.subtitle ? <DaySubtitle text={day.subtitle} /> : <div className="mb-3" />}
      <SessionList
        sessions={day.sessions}
        statusOf={(session) => sessionStatus(session, now)}
        linkSuffix={linkSuffix}
        emptyMessage="No sessions on this day yet."
        toRate={toRate}
        ratePoints={POINTS.feedback}
      />
    </section>
  );

  const panels = {
    ...Object.fromEntries(agenda.days.map((day) => [day.id, dayPanel(day)])),
    mine: (
      <MyAgenda
        days={agenda.days.map((d) => ({
          id: d.id,
          label: d.label,
          dateLabel: formatLongDate(d.date, tz),
          sessions: d.sessions,
        }))}
        statuses={Object.fromEntries(
          agenda.days.flatMap((d) => d.sessions).map((s) => [s.id, sessionStatus(s, now)]),
        )}
        linkSuffix={linkSuffix}
      />
    ),
  };

  return (
    <div className="space-y-4 lg:!max-w-6xl">
      <AutoRefresh enabled={!now.isOverride} />

      <PageHero
        title="Agenda"
        icon="calendar"
        aside={
          <Link href="/speakers" prefetch className="nav-pill no-underline justify-center !px-4">
            Meet the speakers
          </Link>
        }
      />
      <DevTimeNotice now={now} timezone={config.event.timezone} />

      {agenda.days.length > 0 ? (
        <AgendaSwitcher
          days={agenda.days}
          initial={mine ? 'mine' : (selectedDay?.id ?? agenda.days[0]?.id ?? '')}
          panels={panels}
          timezone={tz}
          extraParams={nowLinkSuffix(now, '&')}
          statuses={Object.fromEntries(agenda.sessions.map((s) => [s.id, sessionStatus(s, now)]))}
          linkSuffix={linkSuffix}
        />
      ) : (
        <p className={cardClass('text-ink-soft')}>No days are set up in the event config yet.</p>
      )}
    </div>
  );
}

/** "Dress code: Formal full suit" with what to wear in bold. Anything else as written. */
function DaySubtitle({ text }: { text: string }) {
  const match = /^(dress code:)\s*(.+)$/i.exec(text.trim());
  return (
    <p className="mb-3 text-sm text-ink-soft">
      {match ? (
        <>
          {match[1]} <strong className="font-semibold text-ink">{match[2]}</strong>
        </>
      ) : (
        text
      )}
    </p>
  );
}
