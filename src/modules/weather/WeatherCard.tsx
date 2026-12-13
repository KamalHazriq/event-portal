import { Icon, type IconName } from '@/components/icons';
import type { EventConfig } from '@/lib/event-schema';
import { formatShortDate, type EventNow } from '@/lib/time';
import { fetchForecast, type ForecastKind } from './forecast';

const ICON: Record<ForecastKind, IconName> = {
  clear: 'sun',
  cloud: 'cloud',
  rain: 'rain',
  storm: 'storm',
  haze: 'haze',
};

const PARTS = [
  ['morning', 'Morning'],
  ['afternoon', 'Afternoon'],
  ['night', 'Night'],
] as const;

/** Shown from a week before the event to its last day. */
const LEAD_DAYS = 7;

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * The forecast for each event day still to come, on Home. A day too far
 * ahead for the forecast says so. Left out when the service cannot be
 * reached, so it never holds up or breaks the page.
 */
export async function WeatherCard({ config, now }: { config: EventConfig; now: EventNow }) {
  const weather = config.weather;
  if (!weather) return null;
  const { startDate, endDate, timezone } = config.event;
  if (now.date < addDays(startDate, -LEAD_DAYS) || now.date > endDate) return null;
  const days = config.days.filter((d) => d.date >= now.date);
  if (days.length === 0) return null;
  const forecast = await fetchForecast(weather.metLocationId);
  if (!forecast) return null;

  return (
    <section
      aria-labelledby="weather-heading"
      className="mt-6 rounded-2xl border border-line bg-surface p-4"
    >
      <h2 id="weather-heading" className="flex items-center gap-2 text-lg font-bold text-ink">
        <Icon name="sun" className="size-5 text-accent" />
        Weather, {weather.place}
      </h2>
      {/* One row per day: the date and temperature, then morning, afternoon and night. */}
      <ul className="mt-3 space-y-2">
        {days.map((day) => {
          const f = forecast.get(day.date);
          return (
            <li key={day.id} className="rounded-xl bg-primary/5 px-3 py-2.5">
              <p className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="text-sm font-bold text-ink">
                  {day.label}
                  <span className="font-normal text-ink-soft">
                    {' '}
                    · {formatShortDate(day.date, timezone)}
                  </span>
                </span>
                {f ? (
                  <span className="text-sm font-semibold tabular-nums text-ink">
                    {f.min}–{f.max}°C
                  </span>
                ) : null}
              </p>
              {f ? (
                <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
                  {PARTS.map(([key, label]) => {
                    const part = f.parts[key];
                    return (
                      <div key={key} className="min-w-0">
                        <dt className="text-xs text-ink-soft">{label}</dt>
                        <dd className="mt-0.5 flex flex-col items-center">
                          {part ? (
                            <>
                              <Icon name={ICON[part.kind]} className="size-6 text-accent" />
                              <span className="mt-0.5 text-[0.8125rem] font-semibold leading-tight text-ink">
                                {part.short}
                              </span>
                            </>
                          ) : (
                            <span className="text-xs text-ink-soft">Not given</span>
                          )}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              ) : (
                <p className="mt-1 text-xs text-ink-soft">
                  Forecast from {formatShortDate(addDays(day.date, -6), timezone)}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-ink-soft">
        Forecast by MET Malaysia, updated through the day.
      </p>
    </section>
  );
}
