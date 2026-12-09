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

/** "Thunderstorms" breaks as "Thunder-storms" when a column is narrow. */
function softBreak(text: string): string {
  return text.replace(/(thunder)(storms)/i, '$1\u00AD$2');
}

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
      <ul className="mt-3 grid grid-cols-3 gap-2">
        {days.map((day) => {
          const f = forecast.get(day.date);
          return (
            <li
              key={day.id}
              className="flex flex-col items-center rounded-xl bg-primary/5 px-2 py-3 text-center"
            >
              <span className="text-sm font-bold text-ink">{day.label}</span>
              <span className="text-xs text-ink-soft">{formatShortDate(day.date, timezone)}</span>
              {f ? (
                <>
                  <Icon name={ICON[f.kind]} className="mt-2 size-8 text-accent" />
                  <span className="mt-1 max-w-full hyphens-manual text-[0.8125rem] font-semibold leading-tight text-ink sm:text-sm">
                    {softBreak(f.summary)}
                  </span>
                  {f.when ? (
                    <span className="text-xs leading-tight text-ink-soft">{f.when}</span>
                  ) : null}
                  <span className="mt-1 text-sm tabular-nums text-ink">
                    {f.min}–{f.max}°C
                  </span>
                </>
              ) : (
                <span className="mt-3 text-xs leading-tight text-ink-soft">
                  Forecast from {formatShortDate(addDays(day.date, -6), timezone)}
                </span>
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
