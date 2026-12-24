/**
 * "Upload many at once": works out from a file's name where it belongs, so
 * the secretariat only checks a list. Pictures become summary posters. A PDF
 * becomes its session's slides, or a file under Resources when several PDFs
 * belong to one session (a session holds one slides file).
 *
 * Pure functions only. See plan.test.ts.
 */

export type PlanSession = {
  id: string;
  day: string;
  title: string;
  /** More words to match on, such as the speakers' names. */
  words: string;
  /** Names of the posters it has now ('' for one with no name). */
  posters: string[];
  hasSlides: boolean;
};

export type PlanResource = { id: string; title: string; files: string[] };

export type PlanPlaces = { sessions: PlanSession[]; resources: PlanResource[] };

export type PlanFile = { name: string; pdf: boolean };

export type PlanRow = {
  /** The value /api/uploads takes as "for". Empty: nothing fits, a person picks. */
  target: string;
  title: string;
};

/** "07.3 - IO_Hub.pdf" becomes "IO Hub". */
export function cleanName(name: string): string {
  return name
    .replace(/\.[A-Za-z0-9]{1,5}$/, '')
    .replace(/_/g, ' ')
    .replace(/^\s*\d{1,3}(?:\.\d{1,2})?\s*[-.)]\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "Breakout Group A" gives "Group A"; null when no group is named. */
export function groupLabel(name: string): string | null {
  const match = /\b(group|team)\s+([a-z]|\d{1,2})\b/i.exec(cleanName(name));
  if (!match) return null;
  const word = match[1]!.toLowerCase() === 'team' ? 'Team' : 'Group';
  return `${word} ${match[2]!.toUpperCase()}`;
}

const SMALL = new Set('a an and at by for from in of on or our s the to with'.split(' '));

function words(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w && !SMALL.has(w)),
  );
}

/** The session whose words fit best. Rare words count more; a tie gives none. */
export function matchSession(name: string, sessions: PlanSession[]): PlanSession | null {
  const bags = sessions.map((s) => words(`${s.title} ${s.words} ${s.id}`));
  const scores = bags.map(() => 0);
  for (const word of words(cleanName(name))) {
    const holders = bags.flatMap((bag, i) => (bag.has(word) ? [i] : []));
    for (const i of holders) scores[i]! += Math.log(1 + sessions.length / holders.length);
  }
  const best = Math.max(0, ...scores);
  const winners = scores.flatMap((score, i) => (best > 0 && best - score < 1e-9 ? [i] : []));
  return winners.length === 1 ? sessions[winners[0]!]! : null;
}

/** Words every resource list may have, so they say nothing about which one. */
const PLAIN = new Set(
  'day sharing slides slide session sessions summary poster posters file files'.split(' '),
);

/** The resource list for a PDF: one named like the file, else its day's slides. */
function matchResource(
  name: string,
  session: PlanSession | null,
  resources: PlanResource[],
): PlanResource | null {
  const inName = words(cleanName(name));
  const byName = resources.find((r) =>
    [...words(r.title)].some((w) => !PLAIN.has(w) && !/^\d+$/.test(w) && inName.has(w)),
  );
  if (byName) return byName;
  if (!session) return null;
  const day = session.day.toLowerCase();
  return (
    resources.find((r) => /slide/i.test(r.title) && r.title.toLowerCase().startsWith(`${day} `)) ??
    null
  );
}

/** Where each file goes, in the order given. */
export function planUploads(files: PlanFile[], places: PlanPlaces): PlanRow[] {
  const matched = files.map((file) => matchSession(file.name, places.sessions));
  return files.map((file, i) => {
    const session = matched[i]!;
    const group = groupLabel(file.name);
    const title = cleanName(file.name).slice(0, 160);
    const shared =
      session !== null &&
      files.some((other, k) => k !== i && other.pdf === file.pdf && matched[k] === session);
    if (file.pdf) {
      if (session && !shared && !group) return { target: `slides:${session.id}`, title };
      const resource = matchResource(file.name, session, places.resources);
      return { target: resource ? `resource:${resource.id}` : '', title };
    }
    if (!session) return { target: '', title };
    if (group || shared) return { target: `poster:${session.id}`, title: group ?? title };
    return { target: `session:${session.id}`, title };
  });
}

/** True when the title is used: a session's only poster and slides go by the session's name. */
export function usesTitle(target: string): boolean {
  return /^(poster|resource):/.test(target);
}

/**
 * What is there already, so nothing goes up twice by accident. '' when the
 * place is free.
 */
export function alreadyThere(row: PlanRow, places: PlanPlaces): string {
  const [kind, id] = row.target.split(':');
  const same = (a: string) => a.trim().toLowerCase() === row.title.trim().toLowerCase();
  if (kind === 'resource') {
    const files = places.resources.find((r) => r.id === id)?.files ?? [];
    return files.some(same) ? 'A file with this title is already there.' : '';
  }
  const session = places.sessions.find((s) => s.id === id);
  if (!session) return '';
  if (kind === 'slides') return session.hasSlides ? 'Has slides now. This replaces them.' : '';
  if (kind === 'poster') {
    return session.posters.some(same) ? 'A poster with this name is already there.' : '';
  }
  return session.posters.length > 0 ? 'Has a poster now. This replaces the first one.' : '';
}
