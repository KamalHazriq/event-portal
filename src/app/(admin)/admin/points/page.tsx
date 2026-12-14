import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { shortDepartment } from '@/lib/departments';
import { getData } from '@/data';
import { addBonus, removeBonus, saveEarlyCutoffs } from '@/modules/points/actions';
import {
  BONUS_KEY,
  BONUS_PRESETS,
  POINT_RULES,
  MAX_BONUS,
  parseBonus,
  POINT_LABELS,
  POINTS,
  earns,
  type PointKind,
} from '@/modules/points/logic';
import { attendanceRules, loadScoreboard } from '@/modules/points/server';
import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Points' };

/** Only the ways that earn points; a kind set to 0 is left off. */
const KINDS = (Object.keys(POINTS) as PointKind[]).filter(earns);

/**
 * Where everyone's points came from: one row per person on the leaderboard,
 * one column per way of earning, so a surprising total can be explained.
 */
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function PointsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin('/admin/points');
  const config = getEventConfig();
  if (!config.features.leaderboard) notFound();

  const params = await searchParams;
  const data = getData();
  const [board, attendees, bonusRaw] = await Promise.all([
    loadScoreboard(),
    data.attendees.list(),
    data.settings.get(BONUS_KEY),
  ]);
  const bonuses = parseBonus(bonusRaw).reverse();
  const rules = await attendanceRules();
  const nameOf = new Map(attendees.map((a) => [a.id, a]));
  const who = typeof params.who === 'string' ? params.who : '';
  const text = (key: string) => (typeof params[key] === 'string' ? (params[key] as string) : '');
  // Waiting for "{Number(confirming.points) < 0 ? 'Yes, take the points' : 'Yes, give the points'}" (see addBonus).
  const confirming =
    params.bonus === 'confirm'
      ? {
          person: text('person'),
          points: text('points'),
          reason: text('reason'),
        }
      : null;
  const notice =
    params.bonus === 'added'
      ? { good: true, text: `Saved the points for ${who}.` }
      : params.bonus === 'removed'
        ? { good: true, text: 'Took that bonus back.' }
        : params.bonus === 'person'
          ? { good: false, text: 'Pick a person from the list, or type their staff number.' }
          : params.bonus === 'points'
            ? { good: false, text: `Points must be a whole number from 1 to ${MAX_BONUS}.` }
            : null;

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Points">
        Where each person&apos;s points come from. They update by themselves; the secretariat are
        left out.
      </AdminPageHeader>

      <section id="bonus" aria-labelledby="bonus-h" className={cardClass('scroll-mt-24')}>
        <h2 id="bonus-h" className="text-lg font-bold text-ink">
          Bonus points
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          For taking part beyond the portal, or a minus number to take points away (late back, say).
          Counts on the leaderboard and the podium at once.
        </p>
        {notice ? (
          <p
            role="status"
            className={`mt-3 rounded-lg border p-3 text-sm font-semibold ${
              notice.good ? 'border-success text-success' : 'border-warning text-warning'
            }`}
          >
            {notice.text}
          </p>
        ) : null}
        {confirming ? (
          <div role="alert" className="mt-3 rounded-lg border-2 border-primary bg-primary/10 p-4">
            <p className="text-lg font-bold text-ink">
              {Number(confirming.points) < 0
                ? `Take ${Math.abs(Number(confirming.points))} points from ${who}`
                : `Give ${confirming.points} points to ${who}`}
              {confirming.reason ? ` for “${confirming.reason}”` : ''}?
            </p>
            <p className="mt-1 text-sm text-ink-soft">
              It adds to their total at once, on the leaderboard and the podium. You can take it
              back later from the list below.
            </p>
            <form action={addBonus} className="mt-3 flex flex-wrap gap-2">
              <input type="hidden" name="person" value={confirming.person} />
              <input type="hidden" name="pointsOther" value={confirming.points} />
              <input type="hidden" name="reason" value={confirming.reason} />
              <input type="hidden" name="confirm" value="yes" />
              <button type="submit" className={buttonClass('primary', 'md')}>
                {Number(confirming.points) < 0 ? 'Yes, take the points' : 'Yes, give the points'}
              </button>
              <Link href="/admin/points#bonus" className={buttonClass('secondary', 'md')}>
                Cancel
              </Link>
            </form>
          </div>
        ) : (
          <form action={addBonus} className="mt-3 space-y-4">
            <label className="block text-sm font-semibold text-ink">
              Who
              <input
                name="person"
                list="bonus-people"
                required
                autoComplete="off"
                placeholder="Start typing a name"
                className={fieldClass('mt-1 block w-full py-2 md:max-w-md')}
              />
              <datalist id="bonus-people">
                {attendees.map((a) => (
                  <option key={a.id} value={`${a.name} (${a.staffNo})`} />
                ))}
              </datalist>
            </label>
            <fieldset>
              <legend className="text-sm font-semibold text-ink">How many points</legend>
              <div className="mt-1 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {BONUS_PRESETS.map((preset) => (
                  <label
                    key={preset.points}
                    className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-line p-3 has-[:checked]:border-2 has-[:checked]:border-primary"
                  >
                    <input
                      type="radio"
                      name="points"
                      value={preset.points}
                      defaultChecked={preset.points === 10}
                      className="mt-1 size-5 shrink-0"
                    />
                    <span>
                      <span className="block font-bold tabular-nums text-ink">
                        {preset.points > 0 ? `+${preset.points}` : `−${Math.abs(preset.points)}`}
                      </span>
                      <span className="block text-sm text-ink-soft">{preset.use}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="grid gap-3 md:grid-cols-[12rem_2fr_auto] md:items-end">
              <label className="block text-sm font-semibold text-ink">
                Or another amount (−{MAX_BONUS} to {MAX_BONUS}; a minus number takes points away)
                <input
                  name="pointsOther"
                  type="number"
                  min={-MAX_BONUS}
                  max={MAX_BONUS}
                  step={1}
                  className={fieldClass('mt-1 block w-full py-2')}
                />
              </label>
              <label className="block text-sm font-semibold text-ink">
                Why (optional)
                <input
                  name="reason"
                  list="bonus-reasons"
                  maxLength={120}
                  className={fieldClass('mt-1 block w-full py-2')}
                />
                <datalist id="bonus-reasons">
                  <option value="Helped on the day" />
                  <option value="Great question on stage" />
                  <option value="Shared in the sharing round" />
                  <option value="Won an activity" />
                </datalist>
              </label>
              <button type="submit" className={buttonClass('primary', 'lg')}>
                Give bonus
              </button>
            </div>
          </form>
        )}

        {bonuses.length > 0 ? (
          <ul className="mt-4 divide-y divide-line rounded-lg border border-line">
            {bonuses.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <span className="min-w-0 text-sm">
                  <strong className="text-ink">
                    {nameOf.get(b.attendeeId)?.name ?? 'Someone no longer on the list'}
                  </strong>
                  <span className="ml-2 font-bold tabular-nums text-primary">
                    {b.points > 0 ? `+${b.points}` : `−${-b.points}`}
                  </span>
                  {b.reason ? <span className="ml-2 text-ink-soft">{b.reason}</span> : null}
                  <span className="ml-2 text-xs text-ink-soft">by {b.by}</span>
                </span>
                <form action={removeBonus}>
                  <input type="hidden" name="id" value={b.id} />
                  <button type="submit" className={buttonClass('secondary', 'sm')}>
                    Remove
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section id="attendance" aria-labelledby="attendance-h" className={cardClass('scroll-mt-24')}>
        <h2 id="attendance-h" className="text-lg font-bold text-ink">
          Attendance points, each day
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          Each day is scanned on its own date: the desk and the kiosk use the day that matches today
          (before the event they use Day 1, and the desk can pick another day at the top of the Desk
          page).{' '}
          {POINTS.onTime > 0
            ? `A scan on a day earns ${POINTS.checkIn} points, and a scan before the early time below earns ${POINTS.onTime} more.`
            : `A scan on a day earns ${POINTS.checkIn} points, early or late.`}{' '}
          No scan that day: nothing. Participants see these rules on My points.
        </p>
        {params.early === 'saved' ? (
          <p
            role="status"
            className="mt-3 rounded-lg border border-success p-3 text-sm font-semibold text-success"
          >
            Saved. Points update at once.
          </p>
        ) : null}
        <form action={saveEarlyCutoffs} className="mt-3 space-y-3">
          <ul className="divide-y divide-line rounded-lg border border-line">
            {rules.map((rule) => (
              <li
                key={rule.dayId}
                className="flex flex-wrap items-center justify-between gap-3 p-3"
              >
                <span className="text-sm">
                  <strong className="text-ink">{rule.label}</strong>
                  <span className="ml-2 text-ink-soft">{rule.date}</span>
                  <span className="mt-1 block text-ink-soft">
                    Scanned so far: {rule.early} early, {rule.late} late
                  </span>
                </span>
                <label className="flex items-center gap-2 text-sm font-semibold text-ink">
                  Early means before
                  <input
                    type="datetime-local"
                    name={`early-${rule.dayId}`}
                    defaultValue={rule.earlyBy}
                    required
                    className={fieldClass()}
                  />
                </label>
              </li>
            ))}
          </ul>
          <button type="submit" className={buttonClass('primary', 'lg')}>
            Save the early times
          </button>
          <p className="text-xs text-ink-soft">
            Date and time. Anyone who scans before it is early, anyone after it is late. Left alone,
            early means before the day&apos;s first session starts.
          </p>
        </form>
      </section>

      <section className={cardClass()}>
        <h2 className="text-sm font-bold uppercase tracking-wide text-ink-soft">
          How points are earned
        </h2>
        <ul className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {KINDS.map((kind) => (
            <li key={kind} className="flex justify-between gap-3 text-ink">
              <span>{POINT_LABELS[kind]}</span>
              <span className="tabular-nums text-ink-soft">
                +{POINTS[kind]}
                {POINT_RULES[kind] ? `, ${POINT_RULES[kind]}` : ''}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {board.people.length === 0 ? (
        <p className={cardClass('text-ink-soft')}>Nobody has points yet.</p>
      ) : (
        <div
          className="relative overflow-x-auto rounded-xl border border-line"
          tabIndex={0}
          role="region"
          aria-label="Points per person (scrolls sideways)"
        >
          <table className="w-full text-left text-sm">
            <thead className="bg-muted text-ink-soft">
              <tr>
                <th className="px-3 py-2 font-semibold">#</th>
                <th className="px-3 py-2 font-semibold">Name</th>
                <th className="px-3 py-2 font-semibold">Dept</th>
                <th className="px-3 py-2 text-right font-semibold">Total</th>
                <th className="px-2 py-2 text-right font-semibold">Bonus</th>
                {KINDS.map((kind) => (
                  <th
                    key={kind}
                    className="px-2 py-2 text-right font-semibold"
                    title={POINT_LABELS[kind]}
                  >
                    {POINT_LABELS[kind]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {board.people.map((row) => {
                const score = board.scores.get(row.attendeeId);
                return (
                  <tr key={row.attendeeId} className="border-t border-line bg-surface">
                    <td className="px-3 py-2 tabular-nums text-ink-soft">{row.rank}</td>
                    <td className="px-3 py-2 font-semibold text-ink">{row.name}</td>
                    <td className="px-3 py-2 text-ink">
                      {shortDepartment(config, row.department)}
                    </td>
                    <td className="px-3 py-2 text-right font-bold tabular-nums text-ink">
                      {row.points}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums text-ink-soft">
                      {score?.bonus ? `+${score.bonus}` : '·'}
                    </td>
                    {KINDS.map((kind) => {
                      const count = score?.counts[kind] ?? 0;
                      return (
                        <td key={kind} className="px-2 py-2 text-right tabular-nums text-ink-soft">
                          {count ? (
                            <>
                              {count}
                              <span className="text-xs"> (+{count * POINTS[kind]})</span>
                            </>
                          ) : (
                            '·'
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
