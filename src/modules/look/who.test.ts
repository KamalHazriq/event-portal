import { describe, expect, it } from 'vitest';

import { roleOf, whoIsHere } from './who';
import { FACTS, factFor } from '@/modules/trivia/facts';

describe('roleOf', () => {
  it('groups titles into chief, head, lead and others', () => {
    expect(roleOf('Chief Digital & Information Officer')).toBe('chief');
    expect(roleOf('CDIO')).toBe('chief');
    expect(roleOf('SGM')).toBe('chief');
    expect(roleOf('Head')).toBe('head');
    expect(roleOf('Head (Cyber Security)')).toBe('head');
    expect(roleOf('Team Lead')).toBe('lead');
    expect(roleOf('Lead')).toBe('lead');
    expect(roleOf('Technical Expert')).toBe('other');
    expect(roleOf('Senior Manager')).toBe('other');
    expect(roleOf('')).toBe('other');
  });
});

describe('whoIsHere', () => {
  it('counts roles and departments, biggest department first', () => {
    const who = whoIsHere(
      [
        { name: 'Zara', title: 'Head', department: 'Cores' },
        { name: 'Adam', title: 'Lead', department: 'Corporate & Engineering Services' },
        { title: 'Lead', department: 'Cyber' },
        { title: 'Technical Expert', department: '' },
      ],
      (d) => (d.startsWith('Corporate') ? 'Cores' : d),
    );
    expect(who.total).toBe(4);
    expect(who.roles.find((r) => r.role === 'lead')).toMatchObject({ count: 2, percent: 50 });
    expect(who.departments[0]).toMatchObject({ name: 'Cores', count: 2, percent: 50 });
    expect(who.departments.map((d) => d.name)).toContain('Other');
    expect(who.departments[0]!.names).toEqual(['Adam', 'Zara']);
  });

  it('is all zero with nobody', () => {
    expect(whoIsHere([], (d) => d).roles.every((r) => r.percent === 0)).toBe(true);
  });
});

describe('factFor', () => {
  it('changes every five minutes and stays put in between', () => {
    expect(factFor('2026-12-14', 600)).toBe(factFor('2026-12-14', 604));
    expect(factFor('2026-12-14', 600)).not.toBe(factFor('2026-12-14', 605));
    expect(FACTS.length).toBeGreaterThan(20);
  });
});
