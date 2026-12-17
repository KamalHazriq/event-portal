'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { getData } from '@/data';
import { requireAdminApi } from '@/lib/admin-guard';
import { getEventConfig } from '@/lib/config';
import { localDateTimeToInstant } from '@/lib/time';
import { recordActivity } from '@/modules/admins/record';
import { SCREEN_KEYS } from '@/modules/big-screen/logic';
import { computeEventNumbers, NUMBERS_FROZEN_KEY } from '@/modules/big-screen/load';
import {
  BONUS_KEY,
  BULK_PENDING_PREFIX,
  EARLY_KEY,
  EARLY_VALUE,
  FINAL_KEY,
  FINAL_SHOWN_KEY,
  FREEZE_KEY,
  LOCK_KEY,
  localSecondsToInstant,
  parseBonus,
  parseBonusPoints,
  parseBulkPending,
  parseFrozen,
  resolveBulkPeople,
  type BulkPending,
} from './logic';
import {
  cleanStaffNumber,
  computeLiveScoreboard,
  findByStaffNumber,
  forgetScoreboard,
} from './server';
import { plainText } from '@/lib/text';
import { freezePhotoLikes, unfreezePhotoLikes } from '@/modules/photos/top-server';
import {
  currentDeviceId,
  deviceIdFor,
  deviceIdOrNew,
  startFreshDevice,
} from '@/modules/backup/server';
import { safeNext } from '@/modules/identity/logic';

/**
 * Signs this device in as a person, for points.
 *
 * The staff number alone is enough: it is on the person's record, and it
 * is the same proof that is asked for when a name is already taken. It is
 * not a password: the stakes are a leaderboard, and the secretariat can see
 * and undo any link.
 */
export async function joinLeaderboard(formData: FormData): Promise<void> {
  const config = getEventConfig();
  if (!config.features.leaderboard) redirect('/');

  await deviceIdOrNew();
  const staffNo = cleanStaffNumber(plainText(String(formData.get('staffNo') ?? ''), 40));
  if (!staffNo) redirect('/me?state=missing');

  const person = await findByStaffNumber(staffNo);
  if (!person) redirect('/me?state=no-match');

  await getData().players.link(await deviceIdFor(person.id), person.id);
  redirect('/me?state=joined');
}

/**
 * Signs this device in from the Welcome page, after "Are you ...?". The
 * staff number typed in step 1 comes with it and must be this person's, so
 * nobody can sign in as a colleague by tapping their name. The same person
 * can be signed in on more than one device (a phone and a laptop).
 */
export async function joinAsPerson(formData: FormData): Promise<void> {
  const config = getEventConfig();
  if (!config.features.leaderboard) redirect('/');

  const fromWelcome = formData.get('from') === 'welcome';
  const next = safeNext(formData.get('next'));
  const home = fromWelcome ? '/welcome' : '/me';
  const keep = fromWelcome ? `&next=${encodeURIComponent(next)}` : '';

  await deviceIdOrNew();
  const attendeeId = plainText(String(formData.get('attendeeId') ?? ''), 64);
  const typed = cleanStaffNumber(plainText(String(formData.get('staffNo') ?? ''), 40));

  const data = getData();
  const person = attendeeId ? await data.attendees.get(attendeeId) : null;
  if (!person) redirect(`${home}?state=wrong${keep}`);
  if (typed.toLowerCase() !== cleanStaffNumber(person.staffNo).toLowerCase())
    redirect(`${home}?state=wrong${keep}`);

  await data.players.link(await deviceIdFor(person.id), person.id);
  if (!fromWelcome) redirect('/me?state=joined');

  redirect(next);
}

export async function leaveLeaderboard(): Promise<void> {
  const deviceId = await currentDeviceId();
  if (deviceId) await getData().players.unlink(deviceId);
  // Whoever signs in next on this phone starts from nothing.
  await startFreshDevice();
  redirect('/me?state=left');
}

/* ------------------------------------------------------------------- bonus */

async function assertAdmin(): Promise<string> {
  const auth = await requireAdminApi();
  if (!auth.ok) throw new Error('Not signed in.');
  return auth.session.operator;
}

/**
 * Gives a person extra points by hand, for taking part beyond the portal
 * (helping, a great question on stage). The person is picked by the list in
 * the form, "Name (STAFFNO)"; a bare staff number works too.
 */
export async function addBonus(formData: FormData): Promise<void> {
  const operator = await assertAdmin();
  const data = getData();
  // While frozen a bonus would not count, so it is not taken at all.
  if (await isFrozen()) redirect('/admin/points?bonus=frozen#bonus');
  const typed = plainText(String(formData.get('person') ?? ''), 160);
  const staffNo = (/\(([^()]+)\)\s*$/.exec(typed)?.[1] ?? typed).replace(/\s+/g, '');
  const person = staffNo ? await data.attendees.findByStaffNo(staffNo) : null;
  // A typed amount wins over the suggested one picked.
  const other = String(formData.get('pointsOther') ?? '').trim();
  const points = parseBonusPoints(other || formData.get('points'));
  const reason = plainText(String(formData.get('reason') ?? ''), 120);
  if (!person) redirect('/admin/points?bonus=person#bonus');
  if (points === null) redirect('/admin/points?bonus=points#bonus');

  // Asked first, then given: the page shows "Give 20 points to …?" with a
  // confirm button that sends the same form back with confirm=yes.
  if (formData.get('confirm') !== 'yes') {
    const q = new URLSearchParams({
      bonus: 'confirm',
      person: `${person.name} (${person.staffNo})`,
      who: person.name,
      points: String(points),
      reason,
    });
    redirect(`/admin/points?${q.toString()}#bonus`);
  }

  const entries = parseBonus(await data.settings.get(BONUS_KEY));
  entries.push({
    id: `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    attendeeId: person.id,
    points,
    reason,
    by: operator,
    at: new Date().toISOString(),
  });
  await data.settings.set(BONUS_KEY, JSON.stringify(entries));
  await recordActivity(
    points > 0
      ? `Gave ${points} bonus points to ${person.name}`
      : `Took ${-points} points from ${person.name}`,
    operator,
  );
  forgetScoreboard();
  revalidatePath('/', 'layout');
  redirect(`/admin/points?bonus=added&who=${encodeURIComponent(person.name)}#bonus`);
}

async function isFrozen(): Promise<boolean> {
  return parseFrozen(await getData().settings.get(FREEZE_KEY)) !== null;
}

/**
 * A bonus for many people at once (everyone at Morning Wellness, say): step
 * one. Works out who is meant and keeps that for a moment, then the page
 * asks "Give 10 points to 45 people?" with the names. Nothing is given yet.
 */
export async function prepareBulkBonus(formData: FormData): Promise<void> {
  const operator = await assertAdmin();
  const data = getData();
  if (await isFrozen()) redirect('/admin/points?bulk=frozen#bulk');
  const points = parseBonusPoints(formData.get('points'));
  if (points === null) redirect('/admin/points?bulk=points#bulk');
  const reason = plainText(String(formData.get('reason') ?? ''), 120);
  const [people, bonusRaw] = await Promise.all([
    data.attendees.list(),
    data.settings.get(BONUS_KEY),
  ]);
  const { ids, unmatched, skipped } = resolveBulkPeople({
    ticked: formData.getAll('ids').map(String),
    pasted: String(formData.get('pasted') ?? '').slice(0, 20_000),
    reason,
    people,
    bonuses: parseBonus(bonusRaw),
  });
  if (ids.length === 0 && skipped.length === 0 && unmatched.length === 0)
    redirect('/admin/points?bulk=nobody#bulk');

  const token = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const pending: BulkPending = {
    attendeeIds: ids,
    points,
    reason,
    unmatched: unmatched.slice(0, 50),
    skipped,
    by: operator,
    at: new Date().toISOString(),
  };
  await data.settings.set(`${BULK_PENDING_PREFIX}${token}`, JSON.stringify(pending));
  redirect(`/admin/points?bulk=confirm&token=${token}#bulk`);
}

/**
 * Step two: gives the points to everyone kept in step one. A token is used
 * once only, so a double tap or a reloaded page never pays twice.
 */
export async function giveBulkBonus(formData: FormData): Promise<void> {
  const operator = await assertAdmin();
  const data = getData();
  const token = String(formData.get('token') ?? '').replace(/[^a-z0-9]/g, '');
  const key = `${BULK_PENDING_PREFIX}${token}`;
  const pending = token ? parseBulkPending(await data.settings.get(key)) : null;
  if (!pending) redirect('/admin/points?bulk=gone#bulk');
  if (await isFrozen()) redirect('/admin/points?bulk=frozen#bulk');
  // Only the first press gets through: the claim decides between two taps.
  if (!(await data.settings.claim(`${key}.done`, operator)))
    redirect('/admin/points?bulk=gone#bulk');
  await data.settings.remove(key);

  const at = new Date().toISOString();
  const batch = `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const entries = parseBonus(await data.settings.get(BONUS_KEY));
  pending.attendeeIds.forEach((attendeeId, k) => {
    entries.push({
      id: `${batch}-${k}`,
      attendeeId,
      points: pending.points,
      reason: pending.reason,
      by: operator,
      at,
      batch,
    });
  });
  await data.settings.set(BONUS_KEY, JSON.stringify(entries));
  await recordActivity(
    `Gave ${pending.points} bonus points to ${pending.attendeeIds.length} people` +
      (pending.reason ? ` for "${pending.reason}"` : ''),
    operator,
  );
  forgetScoreboard();
  revalidatePath('/', 'layout');
  redirect(`/admin/points?bulk=added&n=${pending.attendeeIds.length}#bulk`);
}

/** Takes back every bonus given in one go. */
export async function removeBonusBatch(formData: FormData): Promise<void> {
  const operator = await assertAdmin();
  const data = getData();
  if (await isFrozen()) redirect('/admin/points?bonus=frozen#bonus');
  const batch = String(formData.get('batch') ?? '');
  const entries = parseBonus(await data.settings.get(BONUS_KEY));
  const gone = entries.filter((e) => batch && e.batch === batch);
  await data.settings.set(BONUS_KEY, JSON.stringify(entries.filter((e) => !gone.includes(e))));
  if (gone.length > 0)
    await recordActivity(`Took back a bonus from ${gone.length} people`, operator);
  forgetScoreboard();
  revalidatePath('/', 'layout');
  redirect('/admin/points?bonus=removed#bonus');
}

/* ---------------------------------------------------- freeze and lock */

/**
 * Freezes the points: keeps everyone's score as it is this moment. From now
 * on the leaderboard, My points, the projector and the podium all show these
 * totals, and nothing done afterwards counts. Also hides each attendee's
 * place, so nobody can work out the winners before the reveal. Freezing
 * again while frozen changes nothing.
 */
export async function freezePoints(): Promise<void> {
  const operator = await assertAdmin();
  const data = getData();
  if (!(await isFrozen())) {
    const live = await computeLiveScoreboard();
    const snapshot = JSON.stringify({
      at: new Date().toISOString(),
      by: operator,
      scores: [...live.scores.values()],
    });
    await data.settings.set(FREEZE_KEY, snapshot);
    // Kept as the final standings too: they stay after unfreezing.
    await data.settings.set(FINAL_KEY, snapshot);
    // A rehearsal may have left the podium part way or fully revealed: start it
    // again from nothing, so the VIP's button opens on the first stage. Not while
    // the podium is on the projector, so nothing on screen jumps.
    if ((await data.settings.get(SCREEN_KEYS.view)) !== 'podium') {
      await data.settings.set(SCREEN_KEYS.podiumStep, '0');
    }
    await recordActivity('Froze the points and locked the leaderboard', operator);
  }
  forgetScoreboard();
  // The photo likes freeze too, so the most liked photos stay as they are, and
  // the projector starts loading those photos ahead of the reveal.
  await freezePhotoLikes();
  // And "the summit in numbers", counted now with the frozen points, so the
  // figures stand still while they are presented.
  if (!(await data.settings.get(NUMBERS_FROZEN_KEY))) {
    await data.settings.set(NUMBERS_FROZEN_KEY, JSON.stringify(await computeEventNumbers()));
  }
  await data.settings.set(LOCK_KEY, '1');
  forgetScoreboard();
  revalidatePath('/', 'layout');
  redirect('/admin?points=frozen#points-freeze');
}

/** Points count live again, including anything done while they were frozen. */
export async function unfreezePoints(): Promise<void> {
  const operator = await assertAdmin();
  const data = getData();
  await data.settings.remove(FREEZE_KEY);
  await data.settings.remove(LOCK_KEY);
  await unfreezePhotoLikes();
  await data.settings.remove(NUMBERS_FROZEN_KEY);
  await recordActivity('Unfroze the points', operator);
  forgetScoreboard();
  revalidatePath('/', 'layout');
  redirect('/admin?points=live#points-freeze');
}

/**
 * Rebuilds the final standings as they were at a moment (normally the last
 * freeze, which was later undone) and saves them. Shows nothing new to
 * attendees: that is the switch below.
 */
export async function saveFinalStandings(formData: FormData): Promise<void> {
  const operator = await assertAdmin();
  const config = getEventConfig();
  const at = localSecondsToInstant(String(formData.get('at') ?? ''), (minute) =>
    localDateTimeToInstant(minute, config.event.timezone),
  );
  if (!at) redirect('/admin?final=bad-time#final-leaderboard');
  const board = await computeLiveScoreboard({ asOf: at });
  await getData().settings.set(
    FINAL_KEY,
    JSON.stringify({ at: at.toISOString(), by: operator, scores: [...board.scores.values()] }),
  );
  await recordActivity('Saved the final leaderboard', operator);
  revalidatePath('/', 'layout');
  redirect('/admin?final=saved#final-leaderboard');
}

/** Shows the final standings to everyone on the leaderboard page, or hides them. */
export async function setFinalShown(formData: FormData): Promise<void> {
  const operator = await assertAdmin();
  const data = getData();
  const show = formData.get('show') === 'on';
  if (show) await data.settings.set(FINAL_SHOWN_KEY, '1');
  else await data.settings.remove(FINAL_SHOWN_KEY);
  await recordActivity(
    show ? 'Showed the final leaderboard to everyone' : 'Hid the final leaderboard',
    operator,
  );
  revalidatePath('/', 'layout');
  redirect(`/admin?final=${show ? 'shown' : 'hidden'}#final-leaderboard`);
}

/** Shows or hides each attendee's place, without changing the frozen points. */
export async function setLeaderboardLock(formData: FormData): Promise<void> {
  const operator = await assertAdmin();
  const data = getData();
  const lock = formData.get('lock') === 'on';
  if (lock) await data.settings.set(LOCK_KEY, '1');
  else await data.settings.remove(LOCK_KEY);
  await recordActivity(lock ? 'Locked the leaderboard' : 'Showed the leaderboard again', operator);
  revalidatePath('/', 'layout');
  redirect(`/admin?points=${lock ? 'locked' : 'shown'}#points-freeze`);
}

/** Takes one bonus back. */
export async function removeBonus(formData: FormData): Promise<void> {
  const operator = await assertAdmin();
  const data = getData();
  if (await isFrozen()) redirect('/admin/points?bonus=frozen#bonus');
  const id = String(formData.get('id') ?? '');
  const entries = parseBonus(await data.settings.get(BONUS_KEY));
  const gone = entries.find((e) => e.id === id);
  await data.settings.set(BONUS_KEY, JSON.stringify(entries.filter((e) => e.id !== id)));
  if (gone) await recordActivity(`Took back ${gone.points} bonus points`, operator);
  forgetScoreboard();
  revalidatePath('/', 'layout');
  redirect('/admin/points?bonus=removed#bonus');
}

/** Saves, for each day, the time before which a scan counts as early. */
export async function saveEarlyCutoffs(formData: FormData): Promise<void> {
  const operator = await assertAdmin();
  const config = getEventConfig();
  const cutoffs: Record<string, string> = {};
  for (const day of config.days) {
    const value = String(formData.get(`early-${day.id}`) ?? '');
    if (EARLY_VALUE.test(value)) cutoffs[day.id] = value;
  }
  await getData().settings.set(EARLY_KEY, JSON.stringify(cutoffs));
  await recordActivity('Changed the early arrival times', operator);
  forgetScoreboard();
  revalidatePath('/', 'layout');
  redirect('/admin/points?early=saved#attendance');
}
