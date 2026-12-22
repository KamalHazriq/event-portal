'use client';

import { useState } from 'react';

import { Icon, type IconName } from '@/components/icons';

import type { ForecastKind, PartForecast } from './forecast';

export type WeatherDay = {
  id: string;
  label: string;
  date: string;
  forecast: {
    min: number;
    max: number;
    summary: string;
    parts: {
      morning: PartForecast | null;
      afternoon: PartForecast | null;
      night: PartForecast | null;
    };
  } | null;
  /** The date the forecast for this day first appears, for a day too far ahead. */
  from: string;
};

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

/**
 * The Home weather card: one day at a time, large enough to read at a
 * glance, with a button per event day to switch. It opens on the first day
 * still to come, which is today during the event.
 */
export function WeatherDays({ place, days }: { place: string; days: WeatherDay[] }) {
  const [pick, setPick] = useState(0);
  const day = days[Math.min(pick, days.length - 1)];
  if (!day) return null;
  const f = day.forecast;

  return (
    <section
      aria-labelledby="weather-heading"
      className="mt-6 rounded-2xl border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="weather-heading" className="flex items-center gap-2 text-lg font-bold text-ink">
          <Icon name="sun" className="size-5 text-accent" />
          Weather, {place}
        </h2>
        {days.length > 1 ? (
          <div role="group" aria-label="Choose a day" className="flex gap-1.5">
            {days.map((d, i) => (
              <button
                key={d.id}
                type="button"
                aria-pressed={i === pick}
                onClick={() => setPick(i)}
                className={`pressable min-h-11 rounded-full border px-3.5 text-sm font-semibold ${
                  i === pick
                    ? 'border-primary bg-primary text-on-primary'
                    : 'border-line bg-surface text-ink hover:border-primary'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div aria-live="polite">
        <p className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-bold text-ink">{day.date}</span>
          {f ? (
            <span className="text-2xl font-bold tabular-nums text-ink">
              {f.min}–{f.max}°C
            </span>
          ) : null}
        </p>

        {f ? (
          <dl className="mt-3 grid grid-cols-3 gap-2">
            {PARTS.map(([key, label]) => {
              const part = f.parts[key];
              return (
                <div
                  key={key}
                  className="flex min-w-0 flex-col items-center rounded-xl bg-primary/5 px-1 py-3 text-center"
                >
                  <dt className="text-sm text-ink-soft">{label}</dt>
                  <dd className="mt-1 flex flex-col items-center">
                    {part ? (
                      <>
                        <Icon name={ICON[part.kind]} className="size-10 text-accent" />
                        <span className="mt-1 font-semibold leading-tight text-ink">
                          {part.short}
                        </span>
                      </>
                    ) : (
                      <span className="mt-2 text-sm text-ink-soft">Not given</span>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        ) : (
          <p className="mt-2 text-sm text-ink-soft">
            The forecast for this day comes on {day.from}.
          </p>
        )}
      </div>

      <p className="mt-3 text-xs text-ink-soft">
        Forecast by MET Malaysia, updated through the day.
        {place.includes('Genting') ? ' Bring a jacket: Genting is cool.' : ''}
      </p>
    </section>
  );
}
