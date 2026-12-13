import type { EventConfig } from '@/lib/event-schema';
import { formatShortDate, type EventNow } from '@/lib/time';
import { fetchForecast } from './forecast';
import { WeatherDays, type WeatherDay } from './WeatherDays';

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

  // Plain data for the day switcher, which runs on the phone.
  const list: WeatherDay[] = days.map((day) => {
    const f = forecast.get(day.date);
    return {
      id: day.id,
      label: day.label,
      date: formatShortDate(day.date, timezone),
      forecast: f ? { min: f.min, max: f.max, parts: f.parts, summary: f.summary } : null,
      from: formatShortDate(addDays(day.date, -6), timezone),
    };
  });
  return <WeatherDays place={weather.place} days={list} />;
}
