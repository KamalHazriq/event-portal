import { describe, expect, it } from 'vitest';

import {
  localSecondsToInstant,
  filterBoard,
  mainContributor,
  pageOf,
  computeScores,
  POINTS,
  rankDepartments,
  parseBonusPoints,
  rankPeople,
  shortName,
  type Score,
  type ScorePerson,
  type ScoreSources,
  findByName,
  leaderboardView,
  standingOf,
  type PersonRow,
  parseBulkPending,
  parseFrozen,
  resolveBulkPeople,
  type BonusEntry,
} from './logic';

const empty: ScoreSources = {
  links: [],
  checkIns: [],
  dayStarts: {},
  feedback: [],
  pollVotes: [],
  photos: [],
  questions: [],
};

describe('computeScores', () => {
  it('counts a check in, with the on time bonus only before the first session', () => {
    const scores = computeScores({
      ...empty,
      dayStarts: { 'day-1': '2026-12-14T01:00:00Z', 'day-2': '2026-12-15T01:00:00Z' },
      checkIns: [
        { attendeeId: 'a', dayId: 'day-1', at: '2026-12-14T00:30:00Z' },
        { attendeeId: 'a', dayId: 'day-2', at: '2026-12-15T02:00:00Z' },
      ],
    });
    expect(scores.get('a')?.total).toBe(2 * POINTS.checkIn + POINTS.onTime);
    expect(scores.get('a')?.counts.onTime).toBe(1);
  });

  it('credits what a phone did to the person it is signed in as, even from before', () => {
    const scores = computeScores({
      ...empty,
      links: [{ deviceId: 'phone-a', attendeeId: 'a' }],
      feedback: [
        { formId: 's1', deviceId: 'phone-a', attendeeId: null },
        { formId: 's2', deviceId: 'phone-x', attendeeId: null },
      ],
      pollVotes: [{ pollId: 'p1', deviceId: 'phone-a' }],
      photos: [{ id: 'ph1', deviceId: 'phone-a' }],
      questions: [{ id: 'q1', deviceId: 'phone-a' }],
    });
    expect(scores.get('a')?.total).toBe(
      POINTS.joined + POINTS.feedback + POINTS.poll + POINTS.photo + POINTS.question,
    );
    // Nobody owns phone-x, so its feedback counts for no one.
    expect(scores.size).toBe(1);
  });

  it('counts one thing once, even from two phones', () => {
    const scores = computeScores({
      ...empty,
      links: [
        { deviceId: 'p1', attendeeId: 'a' },
        { deviceId: 'p2', attendeeId: 'a' },
      ],
      pollVotes: [
        { pollId: 'poll', deviceId: 'p1' },
        { pollId: 'poll', deviceId: 'p2' },
      ],
    });
    expect(scores.get('a')?.counts).toMatchObject({ joined: 1, poll: 1 });
  });

  it('counts every photo, with no daily limit', () => {
    const scores = computeScores({
      ...empty,
      links: [{ deviceId: 'p', attendeeId: 'a' }],
      photos: [
        ...Array.from({ length: 14 }, (_, i) => ({
          id: `d1-${i}`,
          deviceId: 'p',
          day: '2026-12-14',
        })),
        ...Array.from({ length: 2 }, (_, i) => ({
          id: `d2-${i}`,
          deviceId: 'p',
          day: '2026-12-15',
        })),
      ],
    });
    expect(scores.get('a')?.counts.photo).toBe(16);
  });

  it('counts every like, but not on your own things', () => {
    const scores = computeScores({
      ...empty,
      links: [
        { deviceId: 'p', attendeeId: 'a' },
        { deviceId: 'q', attendeeId: 'b' },
        { deviceId: 'p2', attendeeId: 'a' },
      ],
      likes: [
        ...Array.from({ length: 14 }, (_, i) => ({
          ref: `photo:${i}`,
          deviceId: 'p',
          day: '2026-12-14',
          ownerDeviceId: 'q',
        })),
        { ref: 'comment:x', deviceId: 'p', day: '2026-12-15', ownerDeviceId: 'q' },
        // The same photo liked again from their other phone on another day: still one.
        { ref: 'photo:0', deviceId: 'p2', day: '2026-12-15', ownerDeviceId: 'q' },
        { ref: 'comment:x', deviceId: 'p2', day: '2026-12-16', ownerDeviceId: 'q' },
        // Their own photo, liked from their other phone: no point.
        { ref: 'photo:own', deviceId: 'p', day: '2026-12-15', ownerDeviceId: 'p2' },
      ],
    });
    // Photo likes and comment likes are counted apart.
    expect(scores.get('a')?.counts.photoLike).toBe(14);
    expect(scores.get('a')?.counts.commentLike).toBe(1);
    expect(scores.get('b')?.counts.photoLike).toBe(0);
  });

  it('counts every photo comment', () => {
    const scores = computeScores({
      ...empty,
      links: [{ deviceId: 'p', attendeeId: 'a' }],
      photoComments: [
        ...Array.from({ length: 7 }, (_, i) => ({ id: `c${i}`, deviceId: 'p', day: '2026-12-14' })),
        { id: 'd', deviceId: 'p', day: '2026-12-15' },
      ],
    });
    expect(scores.get('a')?.counts.photoComment).toBe(8);
    expect(scores.get('a')?.total).toBe(POINTS.joined + 8 * POINTS.photoComment);
  });

  it('counts one question per talk, and every comment', () => {
    const scores = computeScores({
      ...empty,
      links: [{ deviceId: 'p', attendeeId: 'a' }],
      questions: [
        { id: 'q1', deviceId: 'p', sessionId: 's1' },
        { id: 'q2', deviceId: 'p', sessionId: 's1' },
        { id: 'q3', deviceId: 'p', sessionId: 's2' },
      ],
      comments: Array.from({ length: 12 }, (_, i) => ({
        id: `c${i}`,
        deviceId: 'p',
        sessionId: `s${(i % 6) + 1}`,
      })),
    });
    expect(scores.get('a')?.counts).toMatchObject({ question: 2, comment: 12 });
  });

  it('counts reacting once per talk, and approved comments', () => {
    const scores = computeScores({
      ...empty,
      links: [{ deviceId: 'p', attendeeId: 'a' }],
      reactions: [
        { sessionId: 's1', deviceId: 'p' },
        { sessionId: 's1', deviceId: 'p' },
        { sessionId: 's2', deviceId: 'p' },
      ],
      comments: [{ id: 'c1', deviceId: 'p' }],
    });
    expect(scores.get('a')?.counts).toMatchObject({ reaction: 2, comment: 1 });
    expect(scores.get('a')?.total).toBe(POINTS.joined + 2 * POINTS.reaction + POINTS.comment);
  });

  it('uses a named feedback answer even without a signed in phone', () => {
    const scores = computeScores({
      ...empty,
      feedback: [{ formId: 's1', deviceId: 'x', attendeeId: 'b' }],
    });
    expect(scores.get('b')?.total).toBe(POINTS.feedback);
  });
});

const people: ScorePerson[] = [
  { id: 'a', name: 'Ann', department: 'TNS', isSecretariat: false },
  { id: 'b', name: 'Ben', department: 'TNS', isSecretariat: false },
  { id: 'c', name: 'Cat', department: 'TNS', isSecretariat: false },
  { id: 'd', name: 'Dan', department: 'GRC', isSecretariat: false },
  { id: 'e', name: 'Eve', department: 'GRC', isSecretariat: false },
  { id: 'f', name: 'Fay', department: 'GRC', isSecretariat: false },
  { id: 'g', name: 'Gus', department: 'IO', isSecretariat: false },
  { id: 's', name: 'Sam', department: 'SPTx', isSecretariat: true },
];

function scoresOf(points: Record<string, number>) {
  return new Map(
    Object.entries(points).map(([id, total]) => [
      id,
      { attendeeId: id, total, bonus: 0, counts: {} as Score['counts'] },
    ]),
  );
}

describe('bonus points', () => {
  const base = {
    links: [],
    checkIns: [],
    dayStarts: {},
    feedback: [],
    pollVotes: [],
    photos: [],
    questions: [],
  };

  it('adds the by-hand bonus to the total, and lists someone who has only a bonus', () => {
    const scores = computeScores({
      ...base,
      checkIns: [{ attendeeId: 'a', dayId: 'd1', at: '2026-12-14T09:00:00Z' }],
      bonus: [
        { attendeeId: 'a', points: 20 },
        { attendeeId: 'a', points: 5 },
        { attendeeId: 'z', points: 15 },
      ],
    });
    expect(scores.get('a')?.total).toBe(10 + 25);
    expect(scores.get('a')?.bonus).toBe(25);
    expect(scores.get('z')?.total).toBe(15);
  });

  it('accepts whole numbers from 1 to 100 only', () => {
    expect(parseBonusPoints('10')).toBe(10);
    expect(parseBonusPoints('0')).toBeNull();
    expect(parseBonusPoints('-5')).toBe(-5);
    expect(parseBonusPoints('100')).toBe(100);
    expect(parseBonusPoints('-100')).toBe(-100);
    expect(parseBonusPoints('-101')).toBeNull();
    expect(parseBonusPoints('101')).toBeNull();
    expect(parseBonusPoints('2.5')).toBeNull();
  });
});

describe('rankPeople', () => {
  it('ranks best first and shares a rank on a tie', () => {
    const rows = rankPeople(scoresOf({ a: 10, b: 30, c: 30, d: 5 }), people);
    expect(rows.map((r) => [r.rank, r.name, r.points])).toEqual([
      [1, 'Ben', 30],
      [1, 'Cat', 30],
      [3, 'Ann', 10],
      [4, 'Dan', 5],
    ]);
  });

  it('counts the secretariat too, and keeps someone below zero at the foot', () => {
    const rows = rankPeople(scoresOf({ a: 10, s: 20, d: -5 }), people);
    expect(rows.map((r) => r.points)).toEqual([20, 10, -5]);
    expect(rows[0]!.attendeeId).toBe('s');
  });
});

describe('standingOf', () => {
  const rows = rankPeople(scoresOf({ a: 10, b: 30, c: 30, d: 5 }), people);
  it('gives your points, place and the person just above you', () => {
    expect(standingOf(rows, 'd')).toEqual({
      points: 5,
      rank: 4,
      of: 4,
      ahead: { name: 'Ann', gap: 5 },
      tied: false,
    });
  });
  it('has nobody ahead at the top, and notes a shared place', () => {
    expect(standingOf(rows, 'b')).toMatchObject({ rank: 1, ahead: null, tied: true });
  });
  it('is empty for someone not on the board', () => {
    expect(standingOf(rows, 'zz')).toBeNull();
    expect(standingOf(rows, null)).toBeNull();
  });
});

describe('rankDepartments', () => {
  it('averages per person on the list, so a big team does not win by size', () => {
    const rows = rankDepartments(
      scoresOf({ a: 30, b: 0, c: 0, d: 15, e: 15, f: 15, g: 99 }),
      people,
    );
    expect(rows.map((r) => [r.rank, r.department, r.average])).toEqual([
      [1, 'GRC', 15],
      [2, 'TNS', 10],
    ]);
    // IO has one person, below the minimum team size.
    expect(rows.some((r) => r.department === 'IO')).toBe(false);
  });
});

describe('shortName', () => {
  it('keeps the given names', () => {
    expect(shortName('Aiman Hakim bin Mohd Rafi')).toBe('Aiman Hakim');
    expect(shortName('Kavitha a/p Ariaratnam')).toBe('Kavitha');
    expect(shortName('Lee Chong Wei')).toBe('Lee Chong');
    expect(shortName('Madonna')).toBe('Madonna');
  });
});

describe('findByName', () => {
  const people = [
    { name: 'Nur Aisyah binti Ahmad' },
    { name: 'Muhammad Kamal Hazriq' },
    { name: 'Muhammad Azim bin Hamir' },
    { name: 'Lailatul Zainal' },
  ];
  it('finds people whose name has every word typed, in any case', () => {
    expect(findByName(people, 'muhammad').map((p) => p.name)).toEqual([
      'Muhammad Azim bin Hamir',
      'Muhammad Kamal Hazriq',
    ]);
    expect(findByName(people, 'kamal muh')).toHaveLength(1);
    expect(findByName(people, 'zz')).toEqual([]);
  });
  it('needs a word of three letters, matches the start of a name word, and returns few', () => {
    expect(findByName(people, 'a')).toEqual([]);
    expect(findByName(people, 'mu')).toEqual([]);
    expect(findByName(people, '  ')).toEqual([]);
    expect(findByName(people, 'a aisy', 8).map((p) => p.name)).toEqual(['Nur Aisyah binti Ahmad']);
    expect(findByName(people, 'muh', 1)).toHaveLength(1);
    // The middle of a word does not count, so two or three letters cannot sweep the list.
    expect(findByName(people, 'zim')).toEqual([]);
    expect(findByName(people, 'hamir').map((p) => p.name)).toEqual(['Muhammad Azim bin Hamir']);
  });
});

describe('leaderboardView', () => {
  const rows = (n: number): PersonRow[] =>
    Array.from({ length: n }, (_, i) => ({
      rank: i + 1,
      attendeeId: `p${i + 1}`,
      name: `Person ${i + 1}`,
      department: 'GRC',
      points: 100 - i,
    }));

  it('shows the top ten and nothing else when you are not signed in', () => {
    const view = leaderboardView(rows(40), null);
    expect(view.top.map((r) => r.attendeeId)).toEqual(rows(10).map((r) => r.attendeeId));
    expect(view.nearMe).toEqual([]);
    expect(view.hidden).toBe(30);
  });

  it('adds you and two either side when you are further down', () => {
    const view = leaderboardView(rows(40), 'p25');
    expect(view.nearMe.map((r) => r.attendeeId)).toEqual(['p23', 'p24', 'p25', 'p26', 'p27']);
    expect(view.gapBeforeMe).toBe(true);
    expect(view.hidden).toBe(25);
  });

  it('runs straight on from the top when you are just below it', () => {
    const view = leaderboardView(rows(40), 'p12');
    expect(view.nearMe.map((r) => r.attendeeId)).toEqual(['p11', 'p12', 'p13', 'p14']);
    expect(view.gapBeforeMe).toBe(false);
  });

  it('adds nothing when you are already in the top ten', () => {
    expect(leaderboardView(rows(40), 'p3').nearMe).toEqual([]);
  });

  it('keeps a tie for tenth, but never more than 15 rows at the top', () => {
    const tied = rows(30).map((r, i) => (i >= 9 ? { ...r, rank: 10, points: 50 } : r));
    expect(leaderboardView(tied, null).top).toHaveLength(15);
  });
});

describe('leaderboard search, department and pages', () => {
  const people = [
    {
      rank: 1,
      attendeeId: 'a',
      name: 'Aisyah Rahman',
      department: 'Enterprise Cloud Services',
      points: 50,
    },
    {
      rank: 2,
      attendeeId: 'b',
      name: 'Mei Ling Nathan',
      department: 'Digital, Data & AI',
      points: 40,
    },
    {
      rank: 2,
      attendeeId: 'c',
      name: 'Rahman Ali',
      department: 'Enterprise Cloud Services',
      points: 40,
    },
  ];
  const short = (d: string) => (d === 'Enterprise Cloud Services' ? 'ECS' : 'DDAI');

  it('finds people by any part of the name, keeping their overall rank', () => {
    expect(filterBoard(people, { query: 'rahman' }).map((p) => p.attendeeId)).toEqual(['a', 'c']);
    expect(filterBoard(people, { query: 'mei nathan' }).map((p) => p.rank)).toEqual([2]);
    expect(filterBoard(people, {})).toHaveLength(3);
  });

  it('narrows to one department by its short name, and both together', () => {
    expect(filterBoard(people, { department: 'ECS', departmentOf: short })).toHaveLength(2);
    expect(
      filterBoard(people, { department: 'ECS', query: 'ali', departmentOf: short }).map(
        (p) => p.attendeeId,
      ),
    ).toEqual(['c']);
  });

  it('pages the list, and a page past the end shows the last one', () => {
    const list = Array.from({ length: 45 }, (_, i) => i);
    expect(pageOf(list, 1)).toMatchObject({ page: 1, pages: 3 });
    expect(pageOf(list, 3).items).toEqual([40, 41, 42, 43, 44]);
    expect(pageOf(list, 9).page).toBe(3);
    expect(pageOf([], 1)).toEqual({ items: [], page: 1, pages: 1 });
  });
});

describe('the main contributor line', () => {
  it('names the kind that earned the most points', () => {
    expect(mainContributor({ photo: 42, photoLike: 100, comment: 3 })).toEqual({
      label: 'Photos',
      count: 42,
      points: 42 * POINTS.photo,
    });
    expect(mainContributor({ joined: 1 })).toBeNull();
  });
});

describe('bonus for many people', () => {
  const people = [
    { id: 'a1', name: 'Aisyah Rahman', staffNo: 'D10001' },
    { id: 'a2', name: 'Ben Lim', staffNo: 'D10002' },
    { id: 'a3', name: 'Chong Wei', staffNo: 'D10003' },
    { id: 'a4', name: 'Chong Wei', staffNo: 'D10004' },
    { id: 'a5', name: 'Devi Nair', staffNo: '10012345' },
  ];
  const none: BonusEntry[] = [];

  it('takes ticked people and pasted staff numbers, names and "Name (STAFFNO)"', () => {
    const out = resolveBulkPeople({
      ticked: ['a2'],
      pasted: 'd10001\nDevi  nair\nBen Lim (D10002)\n 10012345 ',
      reason: '',
      people,
      bonuses: none,
    });
    expect(out.ids).toEqual(['a1', 'a2', 'a5']);
    expect(out.unmatched).toEqual([]);
    expect(out.skipped).toEqual([]);
  });

  it('splits on commas, semicolons and tabs (a pasted sheet row)', () => {
    const out = resolveBulkPeople({
      ticked: [],
      pasted: 'Aisyah Rahman\tD10001, D10002; D10003',
      reason: '',
      people,
      bonuses: none,
    });
    expect(out.ids).toEqual(['a1', 'a2', 'a3']);
  });

  it('reports what matches nobody, and never guesses between two people of one name', () => {
    const out = resolveBulkPeople({
      ticked: ['nobody'],
      pasted: 'Chong Wei\nX999\nX999',
      reason: '',
      people,
      bonuses: none,
    });
    expect(out.ids).toEqual([]);
    expect(out.unmatched).toEqual(['Chong Wei', 'X999']);
  });

  it('leaves out anyone who already has a bonus for the same reason', () => {
    const given: BonusEntry[] = [
      { id: 'b1', attendeeId: 'a1', points: 10, reason: 'Morning  Wellness', by: 'x', at: '' },
      { id: 'b2', attendeeId: 'a2', points: 10, reason: 'Helped', by: 'x', at: '' },
    ];
    const out = resolveBulkPeople({
      ticked: ['a1', 'a2'],
      pasted: '',
      reason: 'morning wellness',
      people,
      bonuses: given,
    });
    expect(out.ids).toEqual(['a2']);
    expect(out.skipped).toEqual(['Aisyah Rahman']);
  });

  it('reads a waiting bonus back, and rejects junk', () => {
    const raw = JSON.stringify({
      attendeeIds: ['a1'],
      points: 10,
      reason: 'Morning Wellness',
      unmatched: ['X'],
      skipped: [],
      by: 'desk',
      at: '2026-12-16T00:00:00Z',
    });
    expect(parseBulkPending(raw)?.attendeeIds).toEqual(['a1']);
    expect(parseBulkPending('nonsense')).toBeNull();
    expect(parseBulkPending(null)).toBeNull();
  });
});

describe('frozen points', () => {
  it('reads a snapshot back with every count filled in', () => {
    const raw = JSON.stringify({
      at: '2026-12-16T07:00:00Z',
      by: 'desk',
      scores: [{ attendeeId: 'a1', total: 40, bonus: 10, counts: { photo: 2 } }, { bad: true }],
    });
    const frozen = parseFrozen(raw);
    expect(frozen?.scores).toHaveLength(1);
    expect(frozen?.scores[0]!.total).toBe(40);
    expect(frozen?.scores[0]!.counts.photo).toBe(2);
    expect(frozen?.scores[0]!.counts.feedback).toBe(0);
    expect(parseFrozen('{}')).toBeNull();
    expect(parseFrozen(null)).toBeNull();
  });
});

describe('localSecondsToInstant', () => {
  const utc = (minute: string) => new Date(`${minute}:00Z`);
  it('reads a time with or without seconds', () => {
    expect(localSecondsToInstant('2026-12-16T15:42', utc)?.toISOString()).toBe(
      '2026-12-16T15:42:00.000Z',
    );
    expect(localSecondsToInstant('2026-12-16T15:42:37', utc)?.toISOString()).toBe(
      '2026-12-16T15:42:37.000Z',
    );
  });
  it('turns down anything else', () => {
    expect(localSecondsToInstant('', utc)).toBeNull();
    expect(localSecondsToInstant('yesterday', utc)).toBeNull();
    expect(localSecondsToInstant('2026-12-16T15:42', () => null)).toBeNull();
  });
});
