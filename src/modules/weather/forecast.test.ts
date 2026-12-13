import { describe, expect, it } from 'vitest';
import { parseForecast, partForecast, translateForecast, translateWhen } from './forecast';

describe('weather forecast', () => {
  it('turns MET phrases into short English', () => {
    expect(translateForecast('Ribut petir')).toEqual({ kind: 'storm', summary: 'Thunderstorms' });
    expect(translateForecast('Tiada Hujan')).toEqual({ kind: 'clear', summary: 'No rain' });
    expect(translateForecast('Hujan di beberapa tempat')).toEqual({
      kind: 'rain',
      summary: 'Scattered rain',
    });
    expect(translateForecast('Ribut petir di satu dua tempat').summary).toBe(
      'Isolated thunderstorms',
    );
  });

  it('turns the time of day into English', () => {
    expect(translateWhen('Petang dan Malam')).toBe('Afternoon and night');
    expect(translateWhen('Pagi')).toBe('Morning');
    expect(translateWhen('Sepanjang Hari')).toBe('');
    expect(translateWhen('Tiada')).toBe('');
  });

  it('keeps one forecast per date and skips bad rows', () => {
    const days = parseForecast([
      {
        date: '2026-12-14',
        summary_forecast: 'Ribut petir',
        summary_when: 'Petang dan Malam',
        morning_forecast: 'Tiada Hujan',
        afternoon_forecast: 'Ribut petir',
        night_forecast: 'Hujan di beberapa tempat',
        min_temp: 18,
        max_temp: 24,
      },
      { date: 'soon', min_temp: 1, max_temp: 2 },
      { date: '2026-12-15', summary_forecast: 'Tiada Hujan', summary_when: 'Petang' },
    ]);
    expect([...days.keys()]).toEqual(['2026-12-14']);
    expect(days.get('2026-12-14')).toMatchObject({ when: 'Afternoon and night', min: 18, max: 24 });
    expect(days.get('2026-12-14')?.parts).toEqual({
      morning: { kind: 'clear', short: 'No rain' },
      afternoon: { kind: 'storm', short: 'Storms' },
      night: { kind: 'rain', short: 'Rain' },
    });
    expect(parseForecast({ error: 'x' }).size).toBe(0);
  });

  it('gives each part of the day one short word', () => {
    expect(partForecast('Berangin')).toEqual({ kind: 'cloud', short: 'Windy' });
    expect(partForecast('Berawan')).toEqual({ kind: 'cloud', short: 'Cloudy' });
    expect(partForecast('')).toBeNull();
    expect(partForecast(undefined)).toBeNull();
  });
});
