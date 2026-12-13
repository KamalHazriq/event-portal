/**
 * The weather forecast for the event days, from MET Malaysia through the
 * government open data API (data.gov.my, no key needed). It covers today and
 * the next six days, so each event day appears about a week ahead.
 *
 * The forecast text comes in Malay ("Ribut petir", "Tiada hujan"); this turns
 * it into short English for the Home card.
 */

export type ForecastKind = 'clear' | 'cloud' | 'rain' | 'storm' | 'haze';

export type DayForecast = {
  date: string;
  kind: ForecastKind;
  /** "Thunderstorms", "Scattered rain", "No rain". */
  summary: string;
  /** "Afternoon and night", or empty when it holds all day. */
  when: string;
  min: number;
  max: number;
  /** Morning, afternoon and night, each as a short word ("Storms"). Null when missing. */
  parts: {
    morning: PartForecast | null;
    afternoon: PartForecast | null;
    night: PartForecast | null;
  };
};

export type PartForecast = { kind: ForecastKind; short: string };

type RawDay = {
  date?: unknown;
  morning_forecast?: unknown;
  afternoon_forecast?: unknown;
  night_forecast?: unknown;
  summary_forecast?: unknown;
  summary_when?: unknown;
  min_temp?: unknown;
  max_temp?: unknown;
};

/** One MET forecast phrase to English, with an icon kind. */
export function translateForecast(text: string): { kind: ForecastKind; summary: string } {
  const t = text.trim().toLowerCase();
  const where = /beberapa tempat/.test(t)
    ? 'Scattered '
    : /satu dua tempat/.test(t)
      ? 'Isolated '
      : '';
  const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  if (t.includes('ribut petir'))
    return { kind: 'storm', summary: sentence(`${where.toLowerCase()}thunderstorms`) };
  if (t.includes('tiada hujan')) return { kind: 'clear', summary: 'No rain' };
  if (t.includes('hujan')) return { kind: 'rain', summary: sentence(`${where.toLowerCase()}rain`) };
  if (t.includes('jerebu')) return { kind: 'haze', summary: 'Hazy' };
  if (t.includes('berangin')) return { kind: 'cloud', summary: 'Windy' };
  if (t.includes('mendung') || t.includes('berawan')) return { kind: 'cloud', summary: 'Cloudy' };
  return { kind: 'cloud', summary: sentence(text.trim()) || 'Forecast' };
}

/** "Petang dan Malam" to "Afternoon and night". Empty for all day or none. */
export function translateWhen(text: string): string {
  const t = text.trim().toLowerCase();
  if (!t || t === 'tiada' || t.includes('sepanjang')) return '';
  const words: Record<string, string> = { pagi: 'morning', petang: 'afternoon', malam: 'night' };
  const parts = t
    .split(/\s+dan\s+|,\s*/)
    .map((p) => words[p.trim()])
    .filter(Boolean);
  if (parts.length === 0) return '';
  const joined = parts.join(' and ');
  return joined.charAt(0).toUpperCase() + joined.slice(1);
}

const SHORT: Record<ForecastKind, string> = {
  clear: 'No rain',
  cloud: 'Cloudy',
  rain: 'Rain',
  storm: 'Storms',
  haze: 'Hazy',
};

/** One part of the day as an icon kind and one short word, or null when missing. */
export function partForecast(text: unknown): PartForecast | null {
  if (typeof text !== 'string' || !text.trim()) return null;
  const { kind, summary } = translateForecast(text);
  // "Windy" and other one-off phrases keep their own word.
  const short = kind === 'cloud' && summary !== 'Cloudy' ? summary : SHORT[kind];
  return { kind, short };
}

/** The API answer to one forecast per date, ignoring anything malformed. */
export function parseForecast(body: unknown): Map<string, DayForecast> {
  const out = new Map<string, DayForecast>();
  if (!Array.isArray(body)) return out;
  for (const raw of body as RawDay[]) {
    if (typeof raw?.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) continue;
    if (typeof raw.min_temp !== 'number' || typeof raw.max_temp !== 'number') continue;
    const { kind, summary } = translateForecast(String(raw.summary_forecast ?? ''));
    const when = kind === 'clear' ? '' : translateWhen(String(raw.summary_when ?? ''));
    out.set(raw.date, {
      date: raw.date,
      kind,
      summary,
      when,
      min: raw.min_temp,
      max: raw.max_temp,
      parts: {
        morning: partForecast(raw.morning_forecast),
        afternoon: partForecast(raw.afternoon_forecast),
        night: partForecast(raw.night_forecast),
      },
    });
  }
  return out;
}

const TTL_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; days: Map<string, DayForecast> }>();

/**
 * The forecast for one MET location, cached for 30 minutes. Null when the
 * service is down or slow: the Home card is simply left out.
 */
export async function fetchForecast(locationId: string): Promise<Map<string, DayForecast> | null> {
  const hit = cache.get(locationId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.days;
  try {
    const url = `https://api.data.gov.my/weather/forecast/?contains=${encodeURIComponent(locationId)}@location__location_id`;
    const response = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return hit?.days ?? null;
    const days = parseForecast(await response.json());
    cache.set(locationId, { at: Date.now(), days });
    return days;
  } catch {
    return hit?.days ?? null;
  }
}
