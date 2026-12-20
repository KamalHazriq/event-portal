/**
 * Setting up an event from one Excel file (Secretariat → Set up an event).
 *
 * The workbook has a sheet each for the event details, the agenda, the
 * speakers, the participants and the resources. This file builds the
 * template (filled with the current event, so the next one starts from it),
 * reads a filled-in workbook back, and says in plain words what is wrong,
 * row by row. Dates and times are accepted the ways people type them, and
 * as Excel stores them (serial numbers). Pure functions, unit tested.
 */
import type { AttendeeImportRow } from '@/data/types';
import { parseAttendeeTable } from '@/lib/attendee-import';
import { normaliseHeader } from '@/lib/csv';
import { mergeConfig, serialiseOverlay, type EventSetup } from '@/lib/config-overlay';
import {
  sessionTypes,
  type Day,
  type EventConfig,
  type Resource,
  type Session,
  type SessionType,
  type Speaker,
} from '@/lib/event-schema';
import type { CellValue, SheetInput } from '@/lib/xlsx/write';

export const SHEETS = {
  howTo: 'How to fill in',
  event: 'Event',
  agenda: 'Agenda',
  speakers: 'Speakers',
  participants: 'Participants',
  resources: 'Resources',
} as const;

export const AGENDA_COLUMNS = [
  'Date',
  'Day name',
  'Start',
  'End',
  'Title',
  'Type',
  'Room',
  'Speakers',
  'Description',
  'Feedback',
] as const;
export const SPEAKER_COLUMNS = ['Name', 'Job title', 'Organisation', 'Bio'] as const;
export const PARTICIPANT_COLUMNS = [
  'Staff number',
  'Name',
  'Job title',
  'Department',
  'Email',
  'Remark',
] as const;
export const RESOURCE_COLUMNS = ['Title', 'Link', 'Description'] as const;

const EVENT_FIELDS = [
  ['Event name', 'name'],
  ['Short name', 'shortName'],
  ['Tagline', 'tagline'],
  ['First day', 'startDate'],
  ['Last day', 'endDate'],
  ['Venue', 'venue'],
  ['City', 'city'],
] as const;

/* ------------------------------------------------------ dates and times */

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const pad = (n: number) => String(n).padStart(2, '0');

function isoFrom(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1) return null;
  if (date.getUTCDate() !== day) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/**
 * A date as 2026-12-14. Takes 2026-12-14, 14/12/2026 (day first, as in
 * Malaysia), 14 Dec 2026, Monday 14 December 2026, Dec 14 2026, and Excel's
 * own serial numbers. Null when it is not a date.
 */
export function readDate(value: string): string | null {
  const text = value.trim().toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ');
  if (!text) return null;
  if (/^\d{5}(\.\d+)?$/.test(text)) {
    // Excel counts days from 30 Dec 1899.
    const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(text)) * 86_400_000);
    return isoFrom(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
  }
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text);
  if (m) return isoFrom(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  if (m) return isoFrom(Number(m[3]), Number(m[2]), Number(m[1]));
  const words = text.split(' ').filter((w) => !/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*$/.test(w));
  const monthAt = words.findIndex((w) => MONTHS.includes(w.slice(0, 3)) && /^[a-z]+$/.test(w));
  if (monthAt === -1) return null;
  const month = MONTHS.indexOf((words[monthAt] as string).slice(0, 3)) + 1;
  const numbers = words.filter((w) => /^\d+(st|nd|rd|th)?$/.test(w)).map((w) => parseInt(w, 10));
  const year = numbers.find((n) => n > 1900);
  const day = numbers.find((n) => n >= 1 && n <= 31);
  if (!year || !day) return null;
  return isoFrom(year, month, day);
}

/**
 * A time as 24-hour 09:00. Takes 9:00, 09.00, 9am, 2:30 PM, 1430, and Excel's
 * own fractions of a day (0.375 is 9:00). Null when it is not a time.
 */
export function readTime(value: string): string | null {
  const text = value.trim().toLowerCase().replace(/\s+/g, '');
  if (!text) return null;
  if (/^0?\.\d+$/.test(text) || /^\d{5}\.\d+$/.test(text)) {
    const fraction = Number(text) % 1;
    const minutes = Math.round(fraction * 24 * 60) % (24 * 60);
    return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
  }
  const m = /^(\d{1,2})(?:[:.h]?(\d{2}))?(?::\d{2})?(am|pm|a\.m\.|p\.m\.)?$/.exec(text);
  if (!m) return null;
  let hours = Number(m[1]);
  const minutes = Number(m[2] ?? 0);
  const half = m[3]?.replace(/\./g, '');
  if (!m[2] && !half) return null; // "9" alone is too unsure
  if (half) {
    if (hours < 1 || hours > 12) return null;
    if (half === 'pm' && hours !== 12) hours += 12;
    if (half === 'am' && hours === 12) hours = 0;
  }
  if (hours > 23 || minutes > 59) return null;
  return `${pad(hours)}:${pad(minutes)}`;
}

/* --------------------------------------------------------- small helpers */

/** Lower case letters, numbers and dashes, for ids in web addresses. */
export function slug(text: string, max = 40): string {
  const out = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/, '');
  return out || 'item';
}

/** Hands out ids that are not taken yet: talk, talk-2, talk-3. */
function idMaker() {
  // The feedback form keeps these two for the whole event.
  const taken = new Set<string>(['event', 'event-final']);
  return (text: string) => {
    const base = slug(text);
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    taken.add(id);
    return id;
  };
}

const TYPE_WORDS: [SessionType, RegExp][] = [
  ['panel', /panel|discussion|forum|dialogue|fireside|q&a/],
  ['breakout', /breakout|workshop|group|clinic|masterclass/],
  ['meal', /lunch|dinner|breakfast|meal|buffet|gala|hi-?tea/],
  ['break', /break|coffee|tea|prayer|rest/],
  ['logistics', /registration|arrival|check.?in|depart|transfer|travel|closing|briefing/],
  ['activity', /activity|game|ice.?breaker|team|sport|zumba|wellness|session|performance/],
  ['talk', /talk|keynote|speech|address|presentation|opening|welcome|remarks|sharing/],
];

/** A session type from what people write ("Keynote" is a talk). */
export function readType(value: string, title = ''): { type: SessionType; guessed: boolean } {
  const text = value.trim().toLowerCase();
  if ((sessionTypes as readonly string[]).includes(text))
    return { type: text as SessionType, guessed: false };
  for (const source of [text, title.toLowerCase()]) {
    if (!source) continue;
    for (const [type, pattern] of TYPE_WORDS)
      if (pattern.test(source)) return { type, guessed: !text };
  }
  return { type: 'activity', guessed: true };
}

function readYesNo(value: string): boolean | null {
  const text = value.trim().toLowerCase();
  if (['yes', 'y', 'true', '1', 'ya'].includes(text)) return true;
  if (['no', 'n', 'false', '0', 'tidak'].includes(text)) return false;
  return null;
}

/** A sheet's rows as records keyed by normalised header. */
function records(rows: string[][] | undefined): { line: number; cells: Record<string, string> }[] {
  if (!rows) return [];
  const headerAt = rows.findIndex((r) => r.some((c) => c.trim()));
  if (headerAt === -1) return [];
  const header = (rows[headerAt] as string[]).map(normaliseHeader);
  const out = [];
  for (let i = headerAt + 1; i < rows.length; i++) {
    const row = rows[i] as string[];
    if (!row.some((c) => c.trim())) continue;
    const cells: Record<string, string> = {};
    header.forEach((h, j) => {
      if (h) cells[h] = (row[j] ?? '').trim();
    });
    out.push({ line: i + 1, cells });
  }
  return out;
}

function cell(cells: Record<string, string>, ...names: string[]): string {
  for (const name of names) {
    const value = cells[normaliseHeader(name)];
    if (value) return value;
  }
  return '';
}

/* ------------------------------------------------------- reading it back */

export type SetupProblem = { sheet: string; row: number | null; text: string };

export type SetupResult = {
  setup: EventSetup | null;
  participants: AttendeeImportRow[];
  /** Must be fixed before the setup can be used. */
  errors: SetupProblem[];
  /** Worth a look, but nothing stops. */
  warnings: SetupProblem[];
};

type Sheet = { name: string; rows: string[][] };

function findSheet(sheets: Sheet[], name: string): Sheet | undefined {
  const want = name.toLowerCase();
  return sheets.find((s) => s.name.trim().toLowerCase() === want);
}

/**
 * Reads a filled-in setup workbook. `base` is the current config: used to
 * check the result against the same rules as the event file, and as the
 * fallback for any event detail left empty.
 */
export function readSetup(sheets: Sheet[], base: EventConfig): SetupResult {
  const errors: SetupProblem[] = [];
  const warnings: SetupProblem[] = [];

  // The event details: a "Field | Value" list.
  const eventSheet = findSheet(sheets, SHEETS.event);
  const eventValues = new Map<string, string>();
  for (const row of eventSheet?.rows ?? []) {
    const [label, value] = [row[0]?.trim() ?? '', row[1]?.trim() ?? ''];
    const field = EVENT_FIELDS.find(([l]) => l.toLowerCase() === label.toLowerCase());
    if (field) eventValues.set(field[1], value);
  }

  // Speakers first, so the agenda can point at them by name.
  const speakerId = idMaker();
  const speakers: Speaker[] = [];
  const speakerByName = new Map<string, Speaker>();
  for (const { line, cells } of records(findSheet(sheets, SHEETS.speakers)?.rows)) {
    const name = cell(cells, 'Name');
    if (!name) {
      errors.push({ sheet: SHEETS.speakers, row: line, text: 'the name is empty' });
      continue;
    }
    if (speakerByName.has(name.toLowerCase())) {
      warnings.push({ sheet: SHEETS.speakers, row: line, text: `${name} is listed twice` });
      continue;
    }
    const speaker: Speaker = {
      id: speakerId(name),
      name: name.slice(0, 120),
      title: cell(cells, 'Job title', 'Title', 'Position').slice(0, 200),
      organisation: cell(cells, 'Organisation', 'Organization', 'Company').slice(0, 160),
      bio: cell(cells, 'Bio', 'Biography', 'About').slice(0, 1200),
    };
    speakers.push(speaker);
    speakerByName.set(name.toLowerCase(), speaker);
  }

  function speakersFor(text: string, line: number): string[] {
    if (!text) return [];
    const ids: string[] = [];
    for (const piece of text
      .split(/[;\n]+/)
      .map((p) => p.trim())
      .filter(Boolean)) {
      let names = [piece];
      // "A, B" is two people only when both are on the Speakers sheet.
      if (!speakerByName.has(piece.toLowerCase()) && piece.includes(',')) {
        const parts = piece
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean);
        if (parts.every((p) => speakerByName.has(p.toLowerCase()))) names = parts;
      }
      for (const name of names) {
        let speaker = speakerByName.get(name.toLowerCase());
        if (!speaker) {
          speaker = {
            id: speakerId(name),
            name: name.slice(0, 120),
            title: '',
            organisation: '',
            bio: '',
          };
          speakers.push(speaker);
          speakerByName.set(name.toLowerCase(), speaker);
          warnings.push({
            sheet: SHEETS.agenda,
            row: line,
            text: `${name} is not on the Speakers sheet, so they were added with just their name`,
          });
        }
        if (!ids.includes(speaker.id)) ids.push(speaker.id);
      }
    }
    return ids;
  }

  // The agenda: one row per session, grouped into days by date.
  const sessionId = idMaker();
  const byDate = new Map<string, { label: string; sessions: Session[] }>();
  for (const { line, cells } of records(findSheet(sheets, SHEETS.agenda)?.rows)) {
    const title = cell(cells, 'Title', 'Session', 'Topic');
    const dateText = cell(cells, 'Date');
    const date = readDate(dateText);
    const start = readTime(cell(cells, 'Start', 'Start time', 'From'));
    const end = readTime(cell(cells, 'End', 'End time', 'To'));
    const missing: string[] = [];
    if (!title) missing.push('a title');
    if (!date) missing.push(dateText ? `a date we can read (got "${dateText}")` : 'a date');
    if (!start) missing.push('a start time like 09:00');
    if (!end) missing.push('an end time like 10:30');
    if (missing.length || !date || !start || !end) {
      errors.push({ sheet: SHEETS.agenda, row: line, text: `needs ${missing.join(', ')}` });
      continue;
    }
    if (end <= start) {
      errors.push({
        sheet: SHEETS.agenda,
        row: line,
        text: `"${title}" ends (${end}) before it starts (${start})`,
      });
      continue;
    }
    const typeText = cell(cells, 'Type');
    const { type, guessed } = readType(typeText, title);
    if (guessed && typeText) {
      warnings.push({
        sheet: SHEETS.agenda,
        row: line,
        text: `type "${typeText}" is not one we know, so "${title}" is shown as ${type}`,
      });
    }
    const feedbackText = cell(cells, 'Feedback');
    const feedback = readYesNo(feedbackText) ?? ['talk', 'panel', 'breakout'].includes(type);
    const day = byDate.get(date) ?? { label: '', sessions: [] };
    if (!day.label) day.label = cell(cells, 'Day name', 'Day').slice(0, 80);
    day.sessions.push({
      id: sessionId(title),
      start,
      end,
      title: title.slice(0, 160),
      description: cell(cells, 'Description', 'Details', 'Notes').slice(0, 1500),
      objectives: [],
      speakerIds: speakersFor(cell(cells, 'Speakers', 'Speaker'), line),
      room: cell(cells, 'Room', 'Venue', 'Location').slice(0, 120),
      type,
      qaEnabled: false,
      feedbackEnabled: feedback,
      plain: false,
      hidden: false,
    });
    byDate.set(date, day);
  }

  const dates = [...byDate.keys()].sort();
  if (dates.length === 0) {
    errors.push({ sheet: SHEETS.agenda, row: null, text: 'the agenda has no sessions' });
  }
  const days: Day[] = dates.map((date, i) => {
    const day = byDate.get(date) as { label: string; sessions: Session[] };
    return {
      id: `day-${i + 1}`,
      date,
      label: day.label || `Day ${i + 1}`,
      subtitle: '',
      sessions: [...day.sessions].sort((a, b) => a.start.localeCompare(b.start)),
    };
  });

  // Resources: title and link.
  const resourceId = idMaker();
  const resources: Resource[] = [];
  for (const { line, cells } of records(findSheet(sheets, SHEETS.resources)?.rows)) {
    const title = cell(cells, 'Title', 'Name');
    const url = cell(cells, 'Link', 'URL', 'Url');
    if (!title || !/^https?:\/\//.test(url)) {
      errors.push({
        sheet: SHEETS.resources,
        row: line,
        text: !title ? 'the title is empty' : 'the link must start with https://',
      });
      continue;
    }
    resources.push({
      id: resourceId(title),
      title: title.slice(0, 160),
      url,
      description: cell(cells, 'Description', 'Notes').slice(0, 400),
      kind: 'link',
      files: [],
    });
  }

  // Participants: the same reader as the Attendees page, so the same columns work.
  const participantSheet = findSheet(sheets, SHEETS.participants);
  let participants: AttendeeImportRow[] = [];
  if (participantSheet && records(participantSheet.rows).length > 0) {
    const parsed = parseAttendeeTable(participantSheet.rows);
    participants = parsed.rows;
    for (const p of parsed.problems) {
      errors.push({ sheet: SHEETS.participants, row: p.row, text: p.reason });
    }
  }

  // The event details, with the agenda's dates when the days are left empty.
  const named = (key: string) => eventValues.get(key) ?? '';
  const readOrNull = (key: string, label: string) => {
    const text = named(key);
    if (!text) return null;
    const date = readDate(text);
    if (!date)
      errors.push({ sheet: SHEETS.event, row: null, text: `${label} "${text}" is not a date` });
    return date;
  };
  const startDate = readOrNull('startDate', 'First day') ?? dates[0] ?? base.event.startDate;
  const endDate = readOrNull('endDate', 'Last day') ?? dates.at(-1) ?? base.event.endDate;
  const name = named('name') || base.event.name;
  if (!named('name')) {
    warnings.push({
      sheet: SHEETS.event,
      row: null,
      text: `no event name, so it stays "${base.event.name}"`,
    });
  }
  const setup: EventSetup = {
    event: {
      name: name.slice(0, 160),
      shortName: (named('shortName') || name).slice(0, 60),
      tagline: named('tagline').slice(0, 200),
      startDate,
      endDate,
      venue: (named('venue') || base.event.venue).slice(0, 200),
      city: named('city').slice(0, 120),
    },
    days,
    speakers,
    resources,
  };
  for (const date of dates) {
    if (date < startDate || date > endDate) {
      warnings.push({
        sheet: SHEETS.agenda,
        row: null,
        text: `sessions on ${date} fall outside the event's first and last day`,
      });
    }
  }

  // Last, the same check as the event file, so a setup that is used always works.
  if (errors.length === 0) {
    const { problems } = mergeConfig(base, serialiseOverlay({ setup }));
    for (const text of problems) errors.push({ sheet: 'Check', row: null, text });
  }

  return { setup: errors.length ? null : setup, participants, errors, warnings };
}

/* ----------------------------------------------------------- the template */

const HOW_TO: CellValue[][] = [
  ['Set up an event: how to fill in this file'],
  ['1. Fill in each sheet: Event, Agenda, Speakers, Participants and Resources.'],
  ['2. Keep the column names in the first row as they are. Add as many rows as you need.'],
  ['3. Dates: 2027-03-14 or 14/03/2027. Times: 09:00, 14:30 or 2:30 PM.'],
  [
    `4. Type (Agenda): one of ${sessionTypes.join(', ')}. Left empty, it is guessed from the title.`,
  ],
  ['5. Speakers (Agenda): the names exactly as on the Speakers sheet, separated by ; if several.'],
  ['6. Feedback (Agenda): yes or no. Left empty, talks, panels and breakouts ask for feedback.'],
  ['7. Participants: staff number and name are needed; the rest helps the check-in desk.'],
  ['8. Resources: links must start with https://'],
  ['9. Save, then upload it on Secretariat → Set up an event. You see a preview first.'],
  [''],
  ['Speaker photos, the logo and colours are added on the Secretariat pages after upload.'],
];

function sheet(name: string, header: readonly string[], rows: CellValue[][]): SheetInput {
  return { name, rows: [[...header], ...rows] };
}

/**
 * The template, filled with `config` (the current event) so the next event
 * starts from it, or empty with one example row each when `blank`.
 * Participants are never filled in: the Attendees page has its own download.
 */
export function setupTemplate(config: EventConfig, blank = false): SheetInput[] {
  const speakerName = new Map(config.speakers.map((s) => [s.id, s.name]));
  const e = config.event;
  const eventRows: CellValue[][] = blank
    ? [
        ['Event name', 'Town Hall 2027'],
        ['Short name', 'Town Hall'],
        ['Tagline', ''],
        ['First day', '2027-03-14'],
        ['Last day', '2027-03-14'],
        ['Venue', 'Main auditorium'],
        ['City', 'Kuala Lumpur'],
      ]
    : [
        ['Event name', e.name],
        ['Short name', e.shortName],
        ['Tagline', e.tagline],
        ['First day', e.startDate],
        ['Last day', e.endDate],
        ['Venue', e.venue],
        ['City', e.city],
      ];
  const agendaRows: CellValue[][] = blank
    ? [
        [
          '2027-03-14',
          'Day 1',
          '09:00',
          '09:30',
          'Registration',
          'logistics',
          'Foyer',
          '',
          '',
          'no',
        ],
        [
          '2027-03-14',
          'Day 1',
          '09:30',
          '10:15',
          'Opening keynote',
          'talk',
          'Main hall',
          'Jane Tan',
          'What the year ahead holds.',
          'yes',
        ],
      ]
    : config.days.flatMap((d) =>
        d.sessions
          .filter((s) => !s.hidden)
          .map((s) => [
            d.date,
            d.label,
            s.start,
            s.end,
            s.title,
            s.type,
            s.room,
            s.speakerIds
              .map((id) => speakerName.get(id) ?? '')
              .filter(Boolean)
              .join('; '),
            s.description,
            s.feedbackEnabled ? 'yes' : 'no',
          ]),
      );
  const speakerRows: CellValue[][] = blank
    ? [['Jane Tan', 'Chief Executive', 'Example Berhad', 'A short bio.']]
    : config.speakers
        .filter((s) => !s.mystery)
        .map((s) => [s.name, s.title, s.organisation, s.bio]);
  const resourceRows: CellValue[][] = blank
    ? [['Event booklet', 'https://example.com/booklet.pdf', 'The programme in full']]
    : config.resources
        .filter((r) => /^https?:\/\//.test(r.url))
        .map((r) => [r.title, r.url, r.description]);
  return [
    { name: SHEETS.howTo, rows: HOW_TO },
    sheet(SHEETS.event, ['Field', 'Value'], eventRows),
    sheet(SHEETS.agenda, AGENDA_COLUMNS, agendaRows),
    sheet(SHEETS.speakers, SPEAKER_COLUMNS, speakerRows),
    sheet(
      SHEETS.participants,
      PARTICIPANT_COLUMNS,
      blank ? [['10001', 'Aisyah Rahman', 'Executive', 'Finance', 'aisyah@example.com', '']] : [],
    ),
    sheet(SHEETS.resources, RESOURCE_COLUMNS, resourceRows),
  ];
}

/* -------------------------------------------------------- the AI helper */

/**
 * A prompt to paste into ChatGPT, Claude or Copilot with a messy agenda or
 * staff list. The answer comes back as tables in the template's columns,
 * ready to paste into the Excel file.
 */
export const AI_PROMPT = `I am setting up an event app. I will paste my event information below (an agenda, a speaker list or a staff list, in any format). Turn it into tables I can paste straight into Excel.

Give one table for each of these that my information covers, with exactly these column headers, in this order:

1. Agenda: ${AGENDA_COLUMNS.join(' | ')}
2. Speakers: ${SPEAKER_COLUMNS.join(' | ')}
3. Participants: ${PARTICIPANT_COLUMNS.join(' | ')}
4. Resources: ${RESOURCE_COLUMNS.join(' | ')}

Rules:
- One row per session, speaker, person or link.
- Date as YYYY-MM-DD (for example 2027-03-14). Start and End as 24-hour HH:MM (for example 09:00, 14:30).
- Type is one of: ${sessionTypes.join(', ')}. Keynotes and speeches are talk; workshops are breakout; lunch and dinner are meal; registration and transfers are logistics; games and ice breakers are activity.
- Speakers (in the Agenda) are the names exactly as in the Speakers table, separated by ; if several.
- Feedback is yes for talks, panels and breakouts, otherwise no.
- Day name is like "Day 1" unless the agenda names its days.
- Leave a cell empty when the information is not there. Do not make anything up.
- Links in Resources must start with https://
- Give each table as tab-separated text in a code block, so I can paste it into Excel.
- After the tables, list anything you were unsure about.

My information:
`;
