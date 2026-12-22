import { expect, test, type Page } from '@playwright/test';

import { readXlsx } from '../../src/lib/xlsx/read';
import { writeXlsx } from '../../src/lib/xlsx/write';

/** Uploading the participant list on the secretariat's Attendees page. */

const PIN = process.env.E2E_ADMIN_PIN ?? '246810';

async function signIn(page: Page): Promise<void> {
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('list-test');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByRole('heading', { name: /^Good (morning|afternoon|evening)/, level: 1 }),
  ).toBeVisible();
}

test('the attendees page needs the PIN', async ({ page, request }) => {
  await page.goto('/admin/attendees');
  await expect(page).toHaveURL(/\/admin\/sign-in/);
  const upload = await request.post('/api/attendees/import', { multipart: { intent: 'x' } });
  expect(upload.status()).toBe(401);
});

// Both test people are secretariat, so the guest counts other tests check
// (78 arrivals expected) never change, whatever order the tests run in.
test('an Excel list uploads, shows up, and a second upload duplicates nobody', async ({ page }) => {
  const tag = Math.random().toString(36).slice(2, 7).toUpperCase();
  const file = writeXlsx([
    {
      name: 'List',
      rows: [
        ['Participants'],
        ['No', 'Staff No', 'Name', 'Role', 'Dept', 'Remarks', 'Email'],
        [
          901,
          `T${tag}1`,
          `Uploaded Person ${tag}`,
          'Secretariat',
          'SPTx',
          '',
          `up.${tag}@example.com`,
        ],
        [902, `T${tag}2`, `Uploaded Helper ${tag}`, 'Secretariat', 'SPTx', '', ''],
      ],
    },
  ]);
  const upload = async () => {
    await page.getByLabel('Participant list file').setInputFiles({
      name: 'participants.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: file,
    });
    await page.getByRole('button', { name: 'Upload' }).click();
  };

  await signIn(page);
  await page.goto('/admin/attendees');
  await upload();
  await expect(page.getByText('Uploaded: 2 added, 0 updated, 0 unchanged.')).toBeVisible();

  // The list filters as you type: no button to press.
  await page.getByLabel('Search the list').fill(tag);
  await expect(
    page.getByRole('cell', { name: new RegExp(`^Uploaded Person ${tag}`) }),
  ).toBeVisible();
  // Flagged as secretariat: the badge next to the name.
  await expect(
    page
      .getByRole('cell', { name: new RegExp(`Uploaded Helper ${tag}`) })
      .locator('span', { hasText: /^Secretariat$/ }),
  ).toBeVisible();

  await upload();
  await expect(page.getByText('Uploaded: 0 added, 0 updated, 2 unchanged.')).toBeVisible();

  // A missing role is filled in by hand.
  await page.getByLabel('Search the list').fill(tag);
  await page.getByRole('link', { name: `Edit Uploaded Person ${tag}` }).click();
  await page.getByLabel('Role').fill(`Fixed role ${tag}`);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved. The changes show everywhere now.')).toBeVisible();
  await page.getByLabel('Search the list').fill(tag);
  await expect(page.getByRole('cell', { name: `Fixed role ${tag}` })).toBeVisible();
});

// Added as secretariat, so the guest counts other tests check never change.
test('a person is added by hand, a taken staff number is refused, and the list downloads', async ({
  page,
}) => {
  const tag = Math.random().toString(36).slice(2, 7).toUpperCase();
  await signIn(page);
  await page.goto('/admin/attendees');

  const add = async (name: string, staffNo: string) => {
    const form = page.locator('#add');
    await page.getByRole('heading', { name: 'Add a person' }).click();
    await form.getByLabel('Full name').fill(name);
    await form.getByLabel(/^Staff number/).fill(staffNo);
    await form.getByLabel('Title').fill('Analyst');
    await form.getByLabel(/^Secretariat/).check();
    await form.getByRole('button', { name: 'Add to the list' }).click();
  };

  await add(`Hand Added ${tag}`, `H${tag}`);
  await expect(page.getByText(`Added Hand Added ${tag} to the list.`)).toBeVisible();
  await page.getByLabel('Search the list').fill(tag);
  await expect(page.getByRole('cell', { name: new RegExp(`^Hand Added ${tag}`) })).toBeVisible();

  // The same staff number again: refused, with a link to who has it.
  await add(`Someone Else ${tag}`, `H${tag}`);
  await expect(page.getByText(`That staff number is already Hand Added ${tag}.`)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open their details' })).toBeVisible();

  // The download has the upload's columns and the new person.
  const response = await page.request.get('/api/attendees/export');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-disposition']).toMatch(/attendees-.*\.xlsx/);
  const [sheet] = readXlsx(Buffer.from(await response.body()));
  expect(sheet?.rows[0]?.slice(0, 7)).toEqual([
    'no',
    'staff_no',
    'name',
    'title',
    'department',
    'remark',
    'email',
  ]);
  expect(sheet?.rows.some((row) => row[2] === `Hand Added ${tag}`)).toBe(true);
});

test('one person is removed from the list, only with the box ticked', async ({ page }) => {
  const tag = Math.random().toString(36).slice(2, 7).toUpperCase();
  await signIn(page);
  await page.goto('/admin/attendees');
  const form = page.locator('#add');
  await page.getByRole('heading', { name: 'Add a person' }).click();
  await form.getByLabel('Full name').fill(`Not Coming ${tag}`);
  await form.getByLabel(/^Staff number/).fill(`R${tag}`);
  await form.getByRole('button', { name: 'Add to the list' }).click();
  await page.getByLabel('Search the list').fill(tag);
  await page.getByRole('link', { name: `Edit Not Coming ${tag}` }).click();

  // A wrong staff number is corrected here.
  await expect(page.getByRole('heading', { name: `Not Coming ${tag}` })).toBeVisible();
  await page.getByLabel('Staff number', { exact: true }).fill(`s${tag}`);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved. The changes show everywhere now.')).toBeVisible();
  await page.getByLabel('Search the list').fill(tag);
  await page.getByRole('link', { name: `Edit Not Coming ${tag}` }).click();
  await expect(page.getByRole('heading', { name: `Not Coming ${tag}` })).toBeVisible();
  await expect(page.getByLabel('Staff number', { exact: true })).toHaveValue(`S${tag}`);

  const remove = page.getByRole('button', { name: `Remove Not Coming ${tag}` });
  await remove.click();
  await expect(page.getByText('Tick the box first to confirm.')).toBeVisible();
  await page.getByLabel(`Yes, remove Not Coming ${tag}`).check();
  await page.getByRole('button', { name: `Remove Not Coming ${tag}` }).click();
  await expect(page.getByText('Removed from the list.')).toBeVisible();
  await page.getByLabel('Search the list').fill(tag);
  await expect(page.getByRole('cell', { name: new RegExp(`^Not Coming ${tag}`) })).toHaveCount(0);
});

test('the attendee download needs the PIN', async ({ request }) => {
  expect((await request.get('/api/attendees/export')).status()).toBe(401);
});

test('removing everyone needs the box ticked', async ({ page }) => {
  await signIn(page);
  await page.goto('/admin/attendees');
  await page.getByRole('heading', { name: 'Uploaded the wrong file?' }).click();
  await page.getByRole('button', { name: 'Remove everyone' }).click();
  await expect(page.getByText('Tick the box to confirm')).toBeVisible();
});
