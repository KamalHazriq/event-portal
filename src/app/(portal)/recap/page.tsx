import type { Metadata } from 'next';

import { PageHero } from '@/components/PageHero';
import { cardClass } from '@/components/ui/classes';
import { getEventConfig } from '@/lib/config';
import { formatShortDate } from '@/lib/time';
import { PosterGrid } from '@/modules/recap/components/PosterGrid';
import { loadRecap } from '@/modules/recap/server';

export const metadata: Metadata = { title: 'Recap' };

/** A poster put up in the secretariat shows at once. */
export const dynamic = 'force-dynamic';

/**
 * The summary poster of each session, day by day, newest day first. The
 * posters are uploaded per session in the secretariat (Agenda or Event
 * info), so this page needs no code change for each new day.
 */
export default async function RecapPage() {
  const config = getEventConfig();
  const days = (await loadRecap()).reverse();
  const timezone = config.event.timezone;

  return (
    <div className="space-y-4">
      <PageHero title="Recap" icon="image" />

      {days.length === 0 ? (
        <p className={cardClass('text-ink-soft')}>
          The session summaries will be here after each day.
        </p>
      ) : (
        days.map((day) => (
          <section
            key={day.dayId}
            id={`day-${day.dayId}`}
            aria-labelledby={`recap-${day.dayId}`}
            className="scroll-mt-24 space-y-3"
          >
            <h2 id={`recap-${day.dayId}`} className="pt-2 text-xl font-bold text-ink">
              {day.label}
              <span className="font-normal text-ink-soft">
                {' '}
                · {formatShortDate(day.date, timezone)}
              </span>
            </h2>
            <PosterGrid
              posters={day.sessions.flatMap(({ session, posters }) =>
                posters.map((poster, k) => ({
                  id: `${session.id}-${k}`,
                  // A named poster (such as one group's) shows its name, then the session.
                  title: poster.label || session.title,
                  subtitle: poster.label ? session.title : undefined,
                  src: poster.url,
                })),
              )}
            />
          </section>
        ))
      )}
    </div>
  );
}
