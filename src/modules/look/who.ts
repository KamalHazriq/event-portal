/**
 * "Who's here" on Home: the people at the summit grouped by role (from their
 * job title) and by department. Pure, so it is easy to test.
 */
export type Role = 'chief' | 'head' | 'lead' | 'other';

export const ROLE_LABELS: Record<Role, string> = {
  chief: 'Chief & SGM',
  head: 'Head',
  lead: 'Lead',
  other: 'Experts & others',
};

/** The role a job title belongs to. "Team Lead" is a lead; "Head" wins over "Lead". */
export function roleOf(title: string): Role {
  const t = title.toLowerCase();
  if (
    /\b(chief|c[a-z]?o|cdio|sgm|gm|senior general manager|general manager|vice president|vp|director|president)\b/.test(
      t,
    )
  ) {
    return 'chief';
  }
  if (/\bhead\b/.test(t)) return 'head';
  if (/\blead(er)?\b/.test(t)) return 'lead';
  return 'other';
}

export type WhoIsHere = {
  total: number;
  roles: { role: Role; label: string; count: number; percent: number }[];
  /** Biggest first, each with its people's names A to Z, and which of them have checked in. */
  departments: {
    name: string;
    count: number;
    percent: number;
    names: string[];
    checkedIn: string[];
  }[];
};

/**
 * The counts, biggest department first. `shortName` turns a department into
 * the short name shown, so two spellings of one team count once. Leave the
 * secretariat out of `people` before calling.
 */
export function whoIsHere(
  people: { name?: string; title: string; department: string; checkedIn?: boolean }[],
  shortName: (department: string) => string,
): WhoIsHere {
  const total = people.length;
  const pct = (n: number) => (total === 0 ? 0 : Math.round((n / total) * 100));
  const roleCounts: Record<Role, number> = { chief: 0, head: 0, lead: 0, other: 0 };
  const deptNames = new Map<string, string[]>();
  const deptIn = new Map<string, string[]>();
  for (const p of people) {
    roleCounts[roleOf(p.title)] += 1;
    const name = p.department.trim() ? shortName(p.department.trim()) : 'Other';
    const list = deptNames.get(name) ?? [];
    list.push(p.name ?? '');
    deptNames.set(name, list);
    if (p.checkedIn && p.name) deptIn.set(name, [...(deptIn.get(name) ?? []), p.name]);
  }
  return {
    total,
    roles: (Object.keys(roleCounts) as Role[]).map((role) => ({
      role,
      label: ROLE_LABELS[role],
      count: roleCounts[role],
      percent: pct(roleCounts[role]),
    })),
    departments: [...deptNames]
      .map(([name, list]) => ({
        name,
        count: list.length,
        percent: pct(list.length),
        names: list.filter(Boolean).sort((a, b) => a.localeCompare(b)),
        checkedIn: (deptIn.get(name) ?? []).sort((a, b) => a.localeCompare(b)),
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  };
}
