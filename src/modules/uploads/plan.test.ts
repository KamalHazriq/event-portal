import { describe, expect, it } from 'vitest';

import eventFile from '../../../config/event.json';
import {
  alreadyThere,
  cleanName,
  groupLabel,
  matchSession,
  planUploads,
  usesTitle,
  type PlanPlaces,
} from './plan';

const speakers = new Map(eventFile.speakers.map((s) => [s.id, s.name]));
const places: PlanPlaces = {
  sessions: eventFile.days.flatMap((d) =>
    d.sessions
      .filter((s) => !['meal', 'break', 'logistics'].includes(s.type))
      .map((s) => ({
        id: s.id,
        day: d.label,
        title: s.title,
        words:
          s.id === 'd3-external'
            ? 'Datuk Guest Speaker'
            : (s.speakerIds ?? []).map((id) => speakers.get(id) ?? '').join(' '),
        posters: [],
        hasSlides: false,
      })),
  ),
  resources: eventFile.resources.map((r) => ({ id: r.id, title: r.title, files: [] })),
};

const plan = (...names: string[]) =>
  planUploads(
    names.map((name) => ({ name, pdf: name.endsWith('.pdf') })),
    places,
  ).map((r) => r.target);

describe('upload many at once', () => {
  it('cleans a file name into a title', () => {
    expect(cleanName('07.3 - Innovation Showcase - IO_Intelligence_Hub.pdf')).toBe(
      'Innovation Showcase - IO Intelligence Hub',
    );
    expect(cleanName('2026 budget.pdf')).toBe('2026 budget');
    expect(groupLabel('08 - Breakout Group a.jpg')).toBe('Group A');
    expect(groupLabel('Group Photo.jpg')).toBeNull();
  });

  it('puts each poster on its session', () => {
    expect(
      plan(
        '01 - Opening Remarks.jpg',
        '02 - Future Perspective 1 - VMF and AI.jpg',
        '03 - Future Perspective 2 - Future-Ready ICT Architecture.jpg',
        '04 - Future Perspective 3 - Secure and Sustainable Platform.jpg',
        '05 - Future Perspective 4 - Strategic Procurement.jpg',
        '06 - Committee Sharing.jpg',
        '07 - Innovation Showcase.png',
        '08 - Breakout Group A.jpg',
        '13 - Breakout Group F.jpeg',
        '14 - Datuk Guest Speaker.jpg',
        '15 - Closing Remarks.jpg',
      ),
    ).toEqual([
      'session:d1-opening',
      'session:d1-future-1',
      'session:d1-future-2',
      'session:d1-future-3',
      'session:d1-future-4',
      'session:d2-committees',
      'session:d2-showcase',
      'poster:d2-breakout',
      'poster:d2-breakout',
      'session:d3-external',
      'session:d3-closing-cdio',
    ]);
  });

  it('puts one PDF on its session, and several for one session under Resources', () => {
    expect(
      plan(
        '05 - Future Perspective 4 - Strategic Procurement.pdf',
        '06.1 - Committee Sharing - SVC.pdf',
        '06.2 - Committee Sharing - DLC.pdf',
        '07 - Innovation Showcase.pdf',
        '07.1 - Innovation Showcase - Drone Inspection.pdf',
        '07.2 - Innovation Showcase - Agentic AI for Developers.pdf',
        '08 - Breakout Group A.pdf',
        '14 - Datuk Guest Speaker.pdf',
      ),
    ).toEqual([
      'slides:d1-future-4',
      'resource:res-day2-slides',
      'resource:res-day2-slides',
      'resource:res-day2-slides',
      'resource:res-day2-slides',
      'resource:res-day2-slides',
      'resource:res-breakouts',
      'slides:d3-external',
    ]);
  });

  it('leaves a name it does not know, or that fits two sessions, for a person', () => {
    expect(plan('IMG_1234.jpg', 'scan.pdf')).toEqual(['', '']);
    expect(matchSession('Remarks.jpg', places.sessions)).toBeNull();
  });

  it('says when something is there already', () => {
    const full: PlanPlaces = {
      sessions: [
        { id: 's1', day: 'Day 1', title: 'One', words: '', posters: ['Group A'], hasSlides: true },
      ],
      resources: [{ id: 'r1', title: 'Slides', files: ['SVC'] }],
    };
    expect(alreadyThere({ target: 'poster:s1', title: 'group a' }, full)).toContain('already');
    expect(alreadyThere({ target: 'poster:s1', title: 'Group B' }, full)).toBe('');
    expect(alreadyThere({ target: 'session:s1', title: '' }, full)).toContain('replaces');
    expect(alreadyThere({ target: 'slides:s1', title: '' }, full)).toContain('replaces');
    expect(alreadyThere({ target: 'resource:r1', title: 'SVC' }, full)).toContain('already');
    expect(alreadyThere({ target: '', title: 'SVC' }, full)).toBe('');
    expect(usesTitle('poster:s1')).toBe(true);
    expect(usesTitle('session:s1')).toBe(false);
  });
});
