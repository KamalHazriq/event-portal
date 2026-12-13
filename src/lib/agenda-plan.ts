/**
 * Agenda plans: ready-made other versions of the agenda, kept in the event
 * file (agendaPlans), such as "CDIO on Day 2" for when a speaker has to move.
 * The secretariat switches one on from Live control. The choice is stored
 * with the other Secretariat edits (config-overlay.ts, key agendaPlan), so
 * every server and every phone follows it within seconds.
 *
 * Sessions keep their ids when they move, so their comments, ratings and
 * reminders stay with them.
 */
import type { EventConfig, Session } from './event-schema';

export type AgendaPlan = EventConfig['agendaPlans'][number];

/** The plan with this id, or null (no id, or a plan no longer in the file). */
export function findPlan(
  config: EventConfig,
  planId: string | null | undefined,
): AgendaPlan | null {
  if (!planId) return null;
  return config.agendaPlans.find((plan) => plan.id === planId) ?? null;
}

/**
 * The agenda with the plan applied: moved sessions go to their new day and
 * times, hidden ones are hidden, the plan's own sessions are added, and each
 * day is put back in time order. A change for a session that is not there,
 * or a day that is not there, is skipped.
 */
export function applyPlan<C extends Pick<EventConfig, 'days'>>(config: C, plan: AgendaPlan): C {
  const dayIds = new Set(config.days.map((d) => d.id));
  const changes = new Map(plan.changes.map((c) => [c.id, c]));
  const moved = new Map<string, Session[]>();

  const days = config.days.map((day) => {
    const kept: Session[] = [];
    for (const session of day.sessions) {
      const change = changes.get(session.id);
      if (!change) {
        kept.push(session);
        continue;
      }
      const next: Session = {
        ...session,
        ...(change.start ? { start: change.start } : {}),
        ...(change.end ? { end: change.end } : {}),
        ...(change.hidden === undefined ? {} : { hidden: change.hidden }),
      };
      const target = change.dayId && dayIds.has(change.dayId) ? change.dayId : day.id;
      if (target === day.id) kept.push(next);
      else moved.set(target, [...(moved.get(target) ?? []), next]);
    }
    return { ...day, sessions: kept };
  });

  return {
    ...config,
    days: days.map((day) => {
      const added = plan.adds.filter((a) => a.dayId === day.id).map((a) => a.session);
      const taken = new Set(day.sessions.map((s) => s.id));
      const sessions = [
        ...day.sessions,
        ...(moved.get(day.id) ?? []),
        ...added.filter((s) => !taken.has(s.id)),
      ];
      // Stable: sessions at the same time keep their order.
      return { ...day, sessions: [...sessions].sort((a, b) => a.start.localeCompare(b.start)) };
    }),
  };
}
