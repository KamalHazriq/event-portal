import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { requireAdmin } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { shortDepartment } from '@/lib/departments';
import { getData } from '@/data';
import {
  addBonus,
  giveBulkBonus,
  prepareBulkBonus,
  removeBonus,
  removeBonusBatch,
  saveEarlyCutoffs,
} from '@/modules/points/actions';
import { BulkPicker } from '@/modules/points/components/BulkPicker';
import {
  BONUS_KEY,
  BONUS_PRESETS,
  BULK_PENDING_PREFIX,
  parseBulkPending,
  POINT_RULES,
  MAX_BONUS,
  parseBonus,
  POINT_LABELS,
  POINTS,
  earns,
  type PointKind,
} from '@/modules/points/logic';
import { attendanceRules, loadScoreboard, readFreeze } from '@/modules/points/server';
import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { FoldCard } from '@/components/admin/FoldCard';
import { eventIsOver } from '@/lib/event-over';
import { isPhotoSession, photoLikes } from '@/modules/photos/social';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Points' };

/** Short column names, so the whole table fits a laptop. Screen readers get the full ones. */
const SHORT: Partial<Record<PointKind | 'total' | 'bonus', string>> = {
  joined: 'Joined',
  checkIn: 'Arrived',
  onTime: 'On time',
  feedback: 'Feedback',
  poll: 'Polls',
  photo: 'Photos',
  question: 'Questions',
  reaction: 'Reactions',
  comment: 'Comments',
  photoLike: 'Photo likes',
  commentLike: 'Comment likes',
  photoComment: 'Photo comments',
};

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
  const over = eventIsOver();
  const data = getData();
  const token = typeof params.token === 'string' ? params.token.replace(/[^a-z0-9]/g, '') : '';
  const [board, attendees, bonusRaw, freeze, pendingRaw, liked, approvedPhotos, comments, links] =
    await Promise.all([
      loadScoreboard(),
      data.attendees.list(),
      data.settings.get(BONUS_KEY),
      readFreeze(),
      params.bulk === 'confirm' && token
        ? data.settings.get(`${BULK_PENDING_PREFIX}${token}`)
        : Promise.resolve(null),
      config.features.photoWall ? photoLikes(null) : Promise.resolve(null),
      config.features.photoWall ? data.photos.list('approved') : Promise.resolve([]),
      config.features.comments ? data.comments.listApproved() : Promise.resolve([]),
      data.players.links(),
    ]);
  const bonuses = parseBonus(bonusRaw).reverse();

  // Sort the table by any column: ?sort=total, bonus or a way of earning.
  const sortKey =
    typeof params.sort === 'string' &&
    (params.sort === 'bonus' || (KINDS as string[]).includes(params.sort))
      ? (params.sort as 'bonus' | PointKind)
      : 'total';
  const valueOf = (attendeeId: string, total: number, key: typeof sortKey) => {
    if (key === 'total') return total;
    const score = board.scores.get(attendeeId);
    return key === 'bonus' ? (score?.bonus ?? 0) : (score?.counts[key] ?? 0);
  };
  const sortedPeople =
    sortKey === 'total'
      ? board.people
      : [...board.people].sort(
          (a, b) =>
            valueOf(b.attendeeId, b.points, sortKey) - valueOf(a.attendeeId, a.points, sortKey) ||
            a.rank - b.rank,
        );

  // Who did the most of each, for the summary above the table. Things people
  // do once (registering, arriving) have no leader, so they are left out.
  const mostOf = KINDS.map((kind) => {
    let best: { name: string; count: number } | null = null;
    for (const row of board.people) {
      const count = board.scores.get(row.attendeeId)?.counts[kind] ?? 0;
      if (count > 0 && (!best || count > best.count)) best = { name: row.name, count };
    }
    return { kind, best };
  }).filter((m) => m.best && m.best.count > 1);
  const personName = new Map(attendees.map((a) => [a.id, a.name]));
  const sharerOf = new Map(links.map((l) => [l.deviceId, personName.get(l.attendeeId) ?? '']));
  const topPhoto = liked
    ? approvedPhotos
        .map((p) => ({ photo: p, likes: liked.counts.get(p.id) ?? 0 }))
        .sort((a, b) => b.likes - a.likes)[0]
    : undefined;
  const topComment = comments
    .filter((c) => !isPhotoSession(c.sessionId))
    .sort((a, b) => b.likes - a.likes)[0];
  const pending = parseBulkPending(pendingRaw);
  const frozen = freeze.frozen;
  // A bonus given to many at once shows as one row; single ones show alone.
  const bonusRows: (
    | { kind: 'one'; entry: (typeof bonuses)[number] }
    | { kind: 'batch'; batch: string; entries: typeof bonuses }
  )[] = [];
  for (const b of bonuses) {
    if (!b.batch) {
      bonusRows.push({ kind: 'one', entry: b });
      continue;
    }
    const row = bonusRows.find((r) => r.kind === 'batch' && r.batch === b.batch);
    if (row && row.kind === 'batch') row.entries.push(b);
    else bonusRows.push({ kind: 'batch', batch: b.batch, entries: [b] });
  }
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
            : params.bonus === 'frozen'
              ? {
                  good: false,
                  text: 'The points are frozen, so bonuses cannot change. Unfreeze them on Overview first.',
                }
              : null;
  const bulkNotice =
    params.bulk === 'added'
      ? { good: true, text: `Gave the points to ${text('n')} people.` }
      : params.bulk === 'points'
        ? { good: false, text: `Points must be a whole number from 1 to ${MAX_BONUS}.` }
        : params.bulk === 'nobody'
          ? { good: false, text: 'Tick some people, or paste their staff numbers.' }
          : params.bulk === 'gone'
            ? {
                good: false,
                text: 'That list was already given, or is too old. Nothing new was given.',
              }
            : params.bulk === 'frozen'
              ? {
                  good: false,
                  text: 'The points are frozen, so nothing was given. Unfreeze them on Overview first.',
                }
              : null;
  const nameList = (ids: string[]) =>
    ids.map((id) => nameOf.get(id)?.name ?? 'Someone no longer on the list');

  const most =
    mostOf.length > 0 ||
    (topPhoto && topPhoto.likes > 0) ||
    (topComment && topComment.likes > 0) ? (
      <section className={cardClass()} aria-labelledby="most-h">
        <h2 id="most-h" className="text-lg font-bold text-ink">
          Most in each
        </h2>
        <ul className="mt-2 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {mostOf.map(({ kind, best }) => (
            <li key={kind} className="min-w-0">
              <span className="block text-ink-soft">{POINT_LABELS[kind]}</span>
              <span className="font-semibold text-ink">{best!.name}</span>{' '}
              <span className="tabular-nums text-ink-soft">({best!.count})</span>
            </li>
          ))}
          {topPhoto && topPhoto.likes > 0 ? (
            <li className="min-w-0">
              <span className="block text-ink-soft">Most liked photo</span>
              <a
                href={`/api/photos/${topPhoto.photo.id}`}
                target="_blank"
                rel="noopener"
                className="font-semibold text-primary"
              >
                {topPhoto.photo.caption || 'Open the photo'}
              </a>{' '}
              <span className="tabular-nums text-ink-soft">
                ({topPhoto.likes} likes
                {sharerOf.get(topPhoto.photo.deviceId)
                  ? `, by ${sharerOf.get(topPhoto.photo.deviceId)}`
                  : ''}
                )
              </span>
            </li>
          ) : null}
          {topComment && topComment.likes > 0 ? (
            <li className="min-w-0">
              <span className="block text-ink-soft">Most liked session comment</span>
              <span className="text-ink">“{topComment.text}”</span>{' '}
              <span className="tabular-nums text-ink-soft">
                ({topComment.likes} likes{topComment.name ? `, by ${topComment.name}` : ''})
              </span>
            </li>
          ) : null}
        </ul>
      </section>
    ) : null;

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Points">
        Where each person&apos;s points come from. They update by themselves; the secretariat are
        left out.
      </AdminPageHeader>

      {frozen ? (
        <p
          role="status"
          className="rounded-lg border-2 border-warning bg-warning/10 p-3 font-semibold text-ink"
        >
          The points are frozen (since{' '}
          {new Date(frozen.at).toLocaleTimeString('en-MY', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
            timeZone: config.event.timezone,
          })}
          ). Everything here shows the frozen totals, and bonuses cannot change.{' '}
          <Link href="/admin?points=open#points-freeze" className="text-primary">
            Unfreeze on Overview
          </Link>
          .
        </p>
      ) : null}

      {over ? most : null}

      <FoldCard
        id="bonus"
        title="Bonus points"
        note="Give one person points, or take some away"
        open={!over || Boolean(params.bonus)}
      >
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

        {bonusRows.length > 0 ? (
          // Folded away so the page stays short; a big group is one line inside.
          <details id="bonus-list" className="mt-4">
            <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-primary">
              Bonuses given so far (
              {bonusRows.reduce((n, row) => n + (row.kind === 'one' ? 1 : row.entries.length), 0)})
            </summary>
            <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
              {bonusRows.map((row) =>
                row.kind === 'one' ? (
                  <li
                    key={row.entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3"
                  >
                    <span className="min-w-0 text-sm">
                      <strong className="text-ink">
                        {nameOf.get(row.entry.attendeeId)?.name ?? 'Someone no longer on the list'}
                      </strong>
                      <span className="ml-2 font-bold tabular-nums text-primary">
                        {row.entry.points > 0 ? `+${row.entry.points}` : `−${-row.entry.points}`}
                      </span>
                      {row.entry.reason ? (
                        <span className="ml-2 text-ink-soft">{row.entry.reason}</span>
                      ) : null}
                      <span className="ml-2 text-xs text-ink-soft">by {row.entry.by}</span>
                    </span>
                    <form action={removeBonus}>
                      <input type="hidden" name="id" value={row.entry.id} />
                      <button type="submit" className={buttonClass('secondary', 'sm')}>
                        Remove
                      </button>
                    </form>
                  </li>
                ) : (
                  <li key={row.batch} className="p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 text-sm">
                        <strong className="text-ink">{row.entries.length} people</strong>
                        <span className="ml-2 font-bold tabular-nums text-primary">
                          {row.entries[0]!.points > 0
                            ? `+${row.entries[0]!.points} each`
                            : `−${-row.entries[0]!.points} each`}
                        </span>
                        {row.entries[0]!.reason ? (
                          <span className="ml-2 text-ink-soft">{row.entries[0]!.reason}</span>
                        ) : null}
                        <span className="ml-2 text-xs text-ink-soft">by {row.entries[0]!.by}</span>
                      </span>
                      <form action={removeBonusBatch}>
                        <input type="hidden" name="batch" value={row.batch} />
                        <button type="submit" className={buttonClass('secondary', 'sm')}>
                          Remove all {row.entries.length}
                        </button>
                      </form>
                    </div>
                    <details className="mt-1">
                      <summary className="cursor-pointer text-sm font-semibold text-primary">
                        Who got it
                      </summary>
                      <ul className="mt-1 divide-y divide-line">
                        {row.entries.map((b) => (
                          <li
                            key={b.id}
                            className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-sm"
                          >
                            <span className="text-ink">
                              {nameOf.get(b.attendeeId)?.name ?? 'Someone no longer on the list'}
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
                    </details>
                  </li>
                ),
              )}
            </ul>
          </details>
        ) : null}
      </FoldCard>

      <FoldCard
        id="bulk"
        title="Bonus for many people at once"
        note="Tick names or paste a list"
        open={!over || Boolean(params.bulk)}
      >
        <p className="mt-1 text-sm text-ink-soft">
          Everyone at Morning Wellness, say. Tick people, paste their staff numbers, or both. You
          see the full list of names before anything is given. Anyone who already has a bonus for
          the same reason is left out, so nobody gets it twice.
        </p>
        {bulkNotice ? (
          <p
            role="status"
            className={`mt-3 rounded-lg border p-3 text-sm font-semibold ${
              bulkNotice.good ? 'border-success text-success' : 'border-warning text-warning'
            }`}
          >
            {bulkNotice.text}
          </p>
        ) : null}
        {params.bulk === 'confirm' && pending ? (
          <div role="alert" className="mt-3 rounded-lg border-2 border-primary bg-primary/10 p-4">
            <p className="text-lg font-bold text-ink">
              {pending.attendeeIds.length === 0
                ? 'Nobody new to give points to.'
                : `${pending.points < 0 ? `Take ${-pending.points} points from` : `Give ${pending.points} points to`} ${pending.attendeeIds.length} ${pending.attendeeIds.length === 1 ? 'person' : 'people'}${pending.reason ? ` for “${pending.reason}”` : ''}?`}
            </p>
            {pending.attendeeIds.length > 0 ? (
              <ol className="mt-2 columns-1 gap-6 text-sm text-ink sm:columns-2 lg:columns-3">
                {nameList(pending.attendeeIds).map((name, k) => (
                  <li key={pending.attendeeIds[k]}>{name}</li>
                ))}
              </ol>
            ) : null}
            {pending.skipped.length > 0 ? (
              <p className="mt-3 text-sm text-ink">
                <strong>Left out, already given for this reason ({pending.skipped.length}):</strong>{' '}
                {pending.skipped.join(', ')}
              </p>
            ) : null}
            {pending.unmatched.length > 0 ? (
              <p className="mt-3 text-sm font-semibold text-warning">
                Not found, so left out ({pending.unmatched.length}): {pending.unmatched.join(', ')}.
                Check the spelling or use their staff number.
              </p>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              {pending.attendeeIds.length > 0 ? (
                <form action={giveBulkBonus}>
                  <input type="hidden" name="token" value={token} />
                  <button type="submit" className={buttonClass('primary', 'md')}>
                    Yes, give the points to {pending.attendeeIds.length}{' '}
                    {pending.attendeeIds.length === 1 ? 'person' : 'people'}
                  </button>
                </form>
              ) : null}
              <Link href="/admin/points#bulk" className={buttonClass('secondary', 'md')}>
                Cancel
              </Link>
            </div>
          </div>
        ) : (
          <form action={prepareBulkBonus} className="mt-3 space-y-4">
            <BulkPicker
              people={[...attendees]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((a) => ({
                  id: a.id,
                  name: a.name,
                  staffNo: a.staffNo,
                  department: shortDepartment(config, a.department),
                }))}
            />
            <label className="block text-sm font-semibold text-ink">
              Or paste staff numbers or names (one per line, or from a sheet)
              <textarea
                name="pasted"
                rows={4}
                className={fieldClass('mt-1 block w-full py-2 font-mono')}
                placeholder={'10012345\n10012346\nAisyah Rahman'}
              />
            </label>
            <div className="grid gap-3 md:grid-cols-[10rem_2fr_auto] md:items-end">
              <label className="block text-sm font-semibold text-ink">
                Points each
                <input
                  name="points"
                  type="number"
                  required
                  min={-MAX_BONUS}
                  max={MAX_BONUS}
                  step={1}
                  defaultValue={10}
                  className={fieldClass('mt-1 block w-full py-2')}
                />
              </label>
              <label className="block text-sm font-semibold text-ink">
                Why
                <input
                  name="reason"
                  required
                  maxLength={120}
                  list="bulk-reasons"
                  placeholder="Morning Wellness"
                  className={fieldClass('mt-1 block w-full py-2')}
                />
                <datalist id="bulk-reasons">
                  <option value="Morning Wellness" />
                  <option value="Group activity" />
                </datalist>
              </label>
              <button type="submit" className={buttonClass('primary', 'lg')}>
                Check the list
              </button>
            </div>
          </form>
        )}
      </FoldCard>

      <FoldCard
        id="attendance"
        title="Attendance points, each day"
        note="What counts as early on each day"
        open={!over || Boolean(params.early)}
      >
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
      </FoldCard>

      <FoldCard
        title="How points are earned"
        note="The points for each thing people do"
        open={false}
      >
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
      </FoldCard>

      {over ? null : most}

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
                {(
                  [
                    ['total', 'Total'],
                    ['bonus', 'Bonus'],
                    ...KINDS.map((kind) => [kind, POINT_LABELS[kind]] as const),
                  ] as const
                ).map(([key, label]) => (
                  <th
                    key={key}
                    className="px-1.5 py-2 text-right font-semibold"
                    aria-sort={sortKey === key ? 'descending' : undefined}
                  >
                    {/* Press a heading to put the most of that first. */}
                    <Link
                      href={key === 'total' ? '/admin/points' : `/admin/points?sort=${key}`}
                      scroll={false}
                      className={`inline-flex items-center gap-1 no-underline hover:text-ink ${
                        sortKey === key ? 'text-ink' : 'text-ink-soft'
                      }`}
                    >
                      {SHORT[key] ? (
                        <>
                          <span aria-hidden="true">{SHORT[key]}</span>
                          <span className="sr-only">{label}</span>
                        </>
                      ) : (
                        label
                      )}
                      {sortKey === key ? <span aria-hidden="true">↓</span> : null}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedPeople.map((row) => {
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
                        <td
                          key={kind}
                          className="whitespace-nowrap px-1.5 py-2 text-right tabular-nums text-ink-soft"
                        >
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
