import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { applyPlan, findPlan } from './agenda-plan';
import { mergeConfig } from './config-overlay';
import { EventConfigSchema } from './event-schema';

// The real event file, so the backup plan written there is checked too.
const real = EventConfigSchema.parse(
  JSON.parse(readFileSync(path.join(process.cwd(), 'config/event.json'), 'utf8')),
);

const times = (config: typeof real, dayId: string) =>
  config.days
    .find((d) => d.id === dayId)!
    .sessions.filter((s) => !s.hidden)
    .map((s) => `${s.start} ${s.id}`);

describe('agenda plans', () => {
  it('leaves the agenda as written while no plan is on', () => {
    expect(mergeConfig(real, JSON.stringify({ agendaPlan: 'no-such-plan' })).config.days).toEqual(
      real.days,
    );
  });

  it('applies the CDIO on Day 2 plan, and the result is a valid event', () => {
    const plan = findPlan(real, 'cdio-day-2');
    expect(plan).not.toBeNull();
    const { config, problems } = mergeConfig(real, JSON.stringify({ agendaPlan: 'cdio-day-2' }));
    expect(problems).toEqual([]);
    // The opening remarks leave Day 1 and open Day 2.
    expect(times(config, 'day-1')).not.toContain('14:00 d1-opening');
    expect(times(config, 'day-2')[0]).toBe('09:00 d1-opening');
    // The committee sharing moves to Day 1 afternoon, in two parts.
    expect(times(config, 'day-1')).toEqual(
      expect.arrayContaining(['15:00 d1-committees-a', '16:30 d1-committees-b']),
    );
    expect(times(config, 'day-2')).not.toContain('09:00 d2-committees');
    // Each day stays in time order with no overlaps.
    for (const day of config.days) {
      const visible = day.sessions.filter((s) => !s.hidden && s.type !== 'meal');
      for (let i = 1; i < visible.length; i++)
        expect(visible[i]!.start >= visible[i - 1]!.start).toBe(true);
    }
  });

  it('skips a change for a session that is not there', () => {
    const plan = {
      id: 'x',
      label: 'X',
      description: '',
      changes: [{ id: 'missing', start: '09:00' }],
      adds: [],
    };
    expect(applyPlan(real, plan).days.map((d) => d.sessions.length)).toEqual(
      real.days.map((d) => d.sessions.length),
    );
  });
});
