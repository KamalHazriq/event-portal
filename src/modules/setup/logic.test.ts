import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { applyOverlay } from '@/lib/config-overlay';
import { EventConfigSchema } from '@/lib/event-schema';
import { readXlsx } from '@/lib/xlsx/read';
import { writeXlsx } from '@/lib/xlsx/write';

import { readDate, readSetup, readTime, readType, setupTemplate, SHEETS, slug } from './logic';

const base = EventConfigSchema.parse(JSON.parse(readFileSync('config/event.test.json', 'utf8')));

/** A workbook as it comes back from Excel: every cell as text. */
function roundTrip(blank: boolean) {
  return readXlsx(writeXlsx(setupTemplate(base, blank)));
}

describe('readDate', () => {
  it('reads the ways people write dates, day first', () => {
    expect(readDate('2027-03-14')).toBe('2027-03-14');
    expect(readDate('14/03/2027')).toBe('2027-03-14');
    expect(readDate('14 Mar 2027')).toBe('2027-03-14');
    expect(readDate('Sunday, 14 March 2027')).toBe('2027-03-14');
    expect(readDate('March 14th, 2027')).toBe('2027-03-14');
  });
  it('reads Excel serial numbers', () => {
    expect(readDate('46460')).toBe('2027-03-14');
  });
  it('refuses what is not a date', () => {
    expect(readDate('31/02/2027')).toBeNull();
    expect(readDate('soon')).toBeNull();
    expect(readDate('')).toBeNull();
  });
});

describe('readTime', () => {
  it('reads the ways people write times', () => {
    expect(readTime('9:00')).toBe('09:00');
    expect(readTime('09.30')).toBe('09:30');
    expect(readTime('9.00')).toBe('09:00');
    expect(readTime('2:30 PM')).toBe('14:30');
    expect(readTime('12pm')).toBe('12:00');
    expect(readTime('12:15am')).toBe('00:15');
    expect(readTime('1430')).toBe('14:30');
    expect(readTime('14:30:00')).toBe('14:30');
  });
  it('reads Excel fractions of a day, alone or with a date', () => {
    expect(readTime('0.375')).toBe('09:00');
    expect(readTime('46460.5')).toBe('12:00');
  });
  it('refuses what is unclear', () => {
    expect(readTime('9')).toBeNull();
    expect(readTime('25:00')).toBeNull();
    expect(readTime('13pm')).toBeNull();
  });
});

describe('readType and slug', () => {
  it('maps common words to a session type', () => {
    expect(readType('Keynote').type).toBe('talk');
    expect(readType('Workshop').type).toBe('breakout');
    expect(readType('', 'Networking lunch')).toEqual({ type: 'meal', guessed: true });
    expect(readType('panel')).toEqual({ type: 'panel', guessed: false });
    expect(readType('something odd')).toEqual({ type: 'activity', guessed: true });
  });
  it('makes ids for web addresses', () => {
    expect(slug('Opening Keynote: The Year Ahead!')).toBe('opening-keynote-the-year-ahead');
    expect(slug('!!!')).toBe('item');
  });
});

describe('the template', () => {
  it('round trips: the current event comes back as a setup that passes the checks', () => {
    const result = readSetup(roundTrip(false), base);
    expect(result.errors).toEqual([]);
    const shown = base.days.flatMap((d) => d.sessions.filter((s) => !s.hidden));
    expect(result.setup?.days.flatMap((d) => d.sessions)).toHaveLength(shown.length);
    expect(result.setup?.event.name).toBe(base.event.name);
  });

  it('the blank one is a working example', () => {
    const result = readSetup(roundTrip(true), base);
    expect(result.errors).toEqual([]);
    expect(result.setup?.event.name).toBe('Town Hall 2027');
    expect(result.setup?.days).toHaveLength(1);
    expect(result.participants).toHaveLength(1);
    const keynote = result.setup?.days[0]?.sessions[1];
    expect(keynote?.speakerIds).toEqual(['jane-tan']);
    expect(keynote?.feedbackEnabled).toBe(true);
  });

  it('the setup replaces the event file once applied', () => {
    const setup = readSetup(roundTrip(true), base).setup!;
    const merged = applyOverlay(
      { ...base, weather: { metLocationId: 'Rc016', place: 'Genting Highlands' } },
      { setup },
    );
    expect(merged.event.name).toBe('Town Hall 2027');
    expect(merged.days.map((d) => d.date)).toEqual(['2027-03-14']);
    expect(merged.agendaPlans).toEqual([]);
    // The old event's forecast does not follow to a new place.
    expect(merged.weather).toBeUndefined();
  });
});

describe('readSetup', () => {
  const sheets = (agenda: string[][], speakers: string[][] = [['Name']]) => [
    {
      name: SHEETS.event,
      rows: [
        ['Field', 'Value'],
        ['Event name', 'Retreat'],
      ],
    },
    {
      name: 'agenda',
      rows: [['Date', 'Start', 'End', 'Title', 'Type', 'Speakers'], ...agenda],
    },
    { name: SHEETS.speakers, rows: speakers },
  ];

  it('names the row and what is wrong', () => {
    const result = readSetup(
      sheets([
        ['14/03/2027', '10:00', '09:00', 'Backwards'],
        ['someday', '09:00', '10:00', 'No date'],
      ]),
      base,
    );
    expect(result.setup).toBeNull();
    expect(result.errors.slice(0, 2)).toEqual([
      { sheet: 'Agenda', row: 2, text: '"Backwards" ends (09:00) before it starts (10:00)' },
      { sheet: 'Agenda', row: 3, text: 'needs a date we can read (got "someday")' },
    ]);
  });

  it('groups by date in order, numbers the days and keeps ids unique', () => {
    const result = readSetup(
      sheets([
        ['15/03/2027', '09:00', '10:00', 'Talk'],
        ['14/03/2027', '11:00', '12:00', 'Talk'],
        ['14/03/2027', '09:00', '10:00', 'Talk'],
      ]),
      base,
    );
    expect(result.errors).toEqual([]);
    const days = result.setup!.days;
    expect(days.map((d) => [d.id, d.date, d.label])).toEqual([
      ['day-1', '2027-03-14', 'Day 1'],
      ['day-2', '2027-03-15', 'Day 2'],
    ]);
    expect(days[0]!.sessions.map((s) => s.start)).toEqual(['09:00', '11:00']);
    const ids = days.flatMap((d) => d.sessions.map((s) => s.id));
    expect(new Set(ids).size).toBe(3);
    expect(result.setup!.event).toMatchObject({ startDate: '2027-03-14', endDate: '2027-03-15' });
  });

  it('adds speakers it does not know, and splits names on ; or on commas between known names', () => {
    const result = readSetup(
      sheets(
        [
          ['14/03/2027', '09:00', '10:00', 'Panel', 'panel', 'Ali; Bea'],
          ['14/03/2027', '10:00', '11:00', 'Duo', 'talk', 'Ali, Bea'],
          ['14/03/2027', '11:00', '12:00', 'Guest', 'talk', 'Dr Chan, CEO'],
        ],
        [['Name'], ['Ali'], ['Bea']],
      ),
      base,
    );
    const sessions = result.setup!.days[0]!.sessions;
    expect(sessions[0]!.speakerIds).toEqual(['ali', 'bea']);
    expect(sessions[1]!.speakerIds).toEqual(['ali', 'bea']);
    expect(sessions[2]!.speakerIds).toEqual(['dr-chan-ceo']);
    expect(result.warnings.map((w) => w.text)).toContain(
      'Dr Chan, CEO is not on the Speakers sheet, so they were added with just their name',
    );
  });

  it('needs at least one session', () => {
    const result = readSetup(sheets([]), base);
    expect(result.errors).toContainEqual({
      sheet: 'Agenda',
      row: null,
      text: 'the agenda has no sessions',
    });
  });
});
