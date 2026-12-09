'use server';

import { ASK_FIRST_KEY } from '@/modules/identity/logic';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { getData } from '@/data';
import { requireAdminApi } from '@/lib/admin-guard';
import { plainText } from '@/lib/text';
import { recordActivity } from '@/modules/admins/record';

import { applySecretariatList } from './secretariat';
import { parseStaffNos, SECRETARIAT_KEY, PARTICIPANT_KEY } from './secretariat-list';

/** Saves the secretariat's staff numbers and marks them at once. */
export async function saveSecretariatList(formData: FormData): Promise<void> {
  const auth = await requireAdminApi();
  if (!auth.ok) throw new Error('Not signed in.');
  const staffNos = parseStaffNos(String(formData.get('staffNos') ?? ''));
  await getData().settings.set(SECRETARIAT_KEY, staffNos.join('\n'));
  await applySecretariatList();
  await recordActivity(
    `Saved the secretariat list (${staffNos.length} staff numbers)`,
    auth.session.operator,
  );
  revalidatePath('/', 'layout');
  redirect('/admin/attendees?secretariat=saved#secretariat');
}

/** Corrects one person's details. A new upload of the master list overwrites them again. */
export async function saveAttendee(formData: FormData): Promise<void> {
  const auth = await requireAdminApi();
  if (!auth.ok) throw new Error('Not signed in.');
  const id = String(formData.get('id') ?? '').slice(0, 64);
  const name = String(formData.get('name') ?? '').trim();
  if (!id || !name) redirect(`/admin/attendees/${id}?error=name`);
  const data = getData();
  const person = await data.attendees.get(id);
  if (!person) redirect('/admin/attendees');
  // A corrected staff number: refused if someone else already has it.
  const givenStaffNo = plainText(String(formData.get('staffNo') ?? ''), 40)
    .replace(/\s+/g, '')
    .toUpperCase();
  const oldStaffNo = person.staffNo.toUpperCase();
  const newStaffNo = givenStaffNo && givenStaffNo !== oldStaffNo ? givenStaffNo : '';
  if (newStaffNo) {
    const holder = await data.attendees.findByStaffNo(newStaffNo);
    if (holder && holder.id !== id)
      redirect(`/admin/attendees/${id}?error=staff-taken&who=${holder.id}`);
  }
  await data.attendees.update(id, {
    name,
    title: String(formData.get('title') ?? ''),
    department: String(formData.get('department') ?? ''),
    remark: String(formData.get('remark') ?? ''),
    email: String(formData.get('email') ?? ''),
    ...(newStaffNo ? { staffNo: newStaffNo } : {}),
  });
  // Secretariat, by staff number in the list, so an upload keeps it.
  // Unticked means "a participant", even if their role says Secretariat.
  const wantSecretariat = formData.get('secretariat') === 'on';
  const [list, participants] = await Promise.all([
    data.settings.get(SECRETARIAT_KEY).then(parseStaffNos),
    data.settings.get(PARTICIPANT_KEY).then(parseStaffNos),
  ]);
  const staffNo = newStaffNo || oldStaffNo;
  // The lists go by staff number: drop the old one, keep the current one.
  const without = (xs: string[]) => xs.filter((s) => s !== staffNo && s !== oldStaffNo);
  await data.settings.set(
    SECRETARIAT_KEY,
    (wantSecretariat ? [...new Set([...list, staffNo])] : without(list)).join('\n'),
  );
  await data.settings.set(
    PARTICIPANT_KEY,
    (wantSecretariat ? without(participants) : [...new Set([...participants, staffNo])]).join('\n'),
  );
  await applySecretariatList();
  await recordActivity(`Edited the details of ${name}`, auth.session.operator);
  revalidatePath('/', 'layout');
  redirect('/admin/attendees?edited=1#who');
}

/** Turns "ask every new phone who they are first" on or off. */
export async function setAskNameFirst(formData: FormData): Promise<void> {
  const auth = await requireAdminApi();
  if (!auth.ok) throw new Error('Not signed in.');
  const on = formData.get('mode') === 'on';
  await getData().settings.set(ASK_FIRST_KEY, on ? 'on' : 'off');
  await recordActivity(
    on ? 'Turned on asking new phones their name' : 'Turned off asking new phones their name',
    auth.session.operator,
  );
  revalidatePath('/', 'layout');
}

/**
 * Adds one person to the list by hand, for someone missing from the
 * uploaded file. Without a staff number they get one that cannot clash with
 * a real one (ADD plus four digits). A staff number already on the list is
 * refused, with a link to that person, so nobody is added twice.
 */
export async function addAttendee(formData: FormData): Promise<void> {
  const auth = await requireAdminApi();
  if (!auth.ok) throw new Error('Not signed in.');
  const field = (key: string, max = 120) => plainText(String(formData.get(key) ?? ''), max).trim();

  const name = field('name');
  if (name.length < 3) redirect('/admin/attendees?result=add-name#add');
  const data = getData();

  let staffNo = field('staffNo', 40).replace(/\s+/g, '').toUpperCase();
  if (staffNo) {
    const existing = await data.attendees.findByStaffNo(staffNo);
    if (existing) redirect(`/admin/attendees?result=add-taken&who=${existing.id}#add`);
  } else {
    for (let i = 0; i < 20 && !staffNo; i++) {
      const candidate = `ADD${String(Math.floor(1000 + Math.random() * 9000))}`;
      if (!(await data.attendees.findByStaffNo(candidate))) staffNo = candidate;
    }
    if (!staffNo) redirect('/admin/attendees?result=add-error#add');
  }

  const email = field('email', 200).toLowerCase();
  const secretariat = formData.get('secretariat') === 'on';
  await data.attendees.importRows([
    {
      no: null,
      staffNo,
      name,
      title: field('title'),
      department: field('department'),
      remark: field('remark') || 'Added by hand',
      ...(email ? { email } : {}),
      isSecretariat: secretariat,
    },
  ]);
  // Keep the secretariat lists in step, as editing a person does.
  if (secretariat) {
    const list = parseStaffNos(await data.settings.get(SECRETARIAT_KEY));
    await data.settings.set(SECRETARIAT_KEY, [...new Set([...list, staffNo])].join('\n'));
    await applySecretariatList();
  }
  await recordActivity(`Added ${name} to the list`, auth.session.operator);
  revalidatePath('/', 'layout');
  redirect(`/admin/attendees?result=added&name=${encodeURIComponent(name)}#who`);
}

/**
 * Takes one person off the list: their check ins, phone link and any lucky
 * draw win go too; feedback they gave stays, without their name. Uploading a
 * list that still has them adds them back.
 */
export async function removeAttendee(formData: FormData): Promise<void> {
  const auth = await requireAdminApi();
  if (!auth.ok) throw new Error('Not signed in.');
  const id = String(formData.get('id') ?? '').slice(0, 64);
  if (formData.get('confirm') !== 'on') redirect(`/admin/attendees/${id}?error=confirm#remove`);
  const data = getData();
  const person = await data.attendees.get(id);
  if (!person) redirect('/admin/attendees#who');
  await data.attendees.remove(id);
  // Off the secretariat lists too, so a later upload does not mark a stranger.
  const staffNo = person.staffNo.toUpperCase();
  for (const key of [SECRETARIAT_KEY, PARTICIPANT_KEY]) {
    const list = parseStaffNos(await data.settings.get(key));
    if (list.includes(staffNo))
      await data.settings.set(key, list.filter((s) => s !== staffNo).join('\n'));
  }
  await recordActivity(`Removed ${person.name} from the list`, auth.session.operator);
  revalidatePath('/', 'layout');
  redirect('/admin/attendees?removed=1#who');
}
