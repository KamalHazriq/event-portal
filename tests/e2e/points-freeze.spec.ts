import { expect, test, type Page } from '@playwright/test';

import { asAttendee } from './as-attendee';

const PIN = process.env.E2E_ADMIN_PIN ?? '246810';
const REASON = 'Morning Wellness check';

async function signIn(page: Page): Promise<void> {
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('freeze-test');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByRole('heading', { name: /^Good (morning|afternoon|evening)/, level: 1 }),
  ).toBeVisible();
}

/** The bulk bonus section of the Points page. */
const bulk = (page: Page) => page.locator('#bulk');

/** Fills the bulk bonus form: one person ticked by search, one pasted, one unknown. */
async function prepareMorningWellness(page: Page): Promise<void> {
  await page.goto('/admin/points#bulk');
  const form = bulk(page);
  await form.getByLabel('Find people').fill('D10040');
  await form.getByRole('button', { name: 'Tick all shown' }).click();
  await expect(form.getByText('1 ticked')).toBeVisible();
  await form.getByLabel(/^Or paste staff numbers/).fill('D10041\nnobody-xyz');
  await form.getByLabel('Points each').fill('7');
  await form.getByLabel('Why', { exact: true }).fill(REASON);
  await form.getByRole('button', { name: 'Check the list' }).click();
}

// One after the other: freezing changes what every page shows.
test.describe.serial('bonus for many people, then freezing the points', () => {
  test('gives one bonus to many people, once only, and can take it all back', async ({ page }) => {
    await signIn(page);
    await prepareMorningWellness(page);

    // Asked first, with the names, and what matched nobody.
    const ask = bulk(page).getByRole('alert');
    await expect(ask).toContainText(`Give 7 points to 2 people for “${REASON}”?`);
    await expect(ask).toContainText('Not found, so left out (1): nobody-xyz');
    await ask.getByRole('button', { name: 'Yes, give the points to 2 people' }).click();
    await expect(bulk(page).getByRole('status')).toContainText('Gave the points to 2 people.');

    // One row for the group.
    const row = page.locator('#bonus li').filter({ hasText: REASON }).first();
    await expect(row).toContainText('2 people');
    await expect(row).toContainText('+7 each');

    // The same people for the same reason again: nobody new, both left out.
    await prepareMorningWellness(page);
    const again = bulk(page).getByRole('alert');
    await expect(again).toContainText('Nobody new to give points to.');
    await expect(again).toContainText('Left out, already given for this reason (2)');
    await expect(again.getByRole('button', { name: /Yes, give/ })).toHaveCount(0);
    await again.getByRole('link', { name: 'Cancel' }).click();

    // Take the whole group back in one go.
    await page
      .locator('#bonus li')
      .filter({ hasText: REASON })
      .first()
      .getByRole('button', { name: 'Remove all 2' })
      .click();
    await expect(page.locator('#bonus').getByRole('status')).toContainText('Took that bonus back');
    await expect(page.locator('#bonus li').filter({ hasText: REASON })).toHaveCount(0);
  });

  test('freezing keeps the points, locks the leaderboard, and unfreezes again', async ({
    page,
    browser,
  }) => {
    await signIn(page);
    await page.goto('/admin');
    const card = page.locator('#points-freeze');
    await expect(card.getByText('Counting live')).toBeVisible();
    await card.getByText('Freeze points and lock the leaderboard…').click();
    await card.getByRole('button', { name: 'Yes, freeze the points now' }).click();
    await expect(card.getByText('Frozen', { exact: true })).toBeVisible();
    await expect(card).toContainText('The leaderboard is locked');

    // While frozen, no bonus is taken, one by one or for many.
    await page.goto('/admin/points#bonus');
    await expect(page.getByText('The points are frozen (since')).toBeVisible();
    await page.getByLabel('Who', { exact: true }).fill('D10040');
    await page.getByLabel(/^Or another amount/).fill('5');
    await page.getByRole('button', { name: 'Give bonus' }).click();
    await expect(page.locator('#bonus').getByRole('status')).toContainText('The points are frozen');
    await prepareMorningWellness(page);
    await expect(bulk(page).getByRole('status')).toContainText('nothing was given');

    // An attendee sees their points but not their place.
    const phone = await browser.newContext();
    const attendee = await phone.newPage();
    await asAttendee(attendee, 'D10040');
    await attendee.goto('/leaderboard');
    await expect(attendee.getByText('The points are final')).toBeVisible();
    await expect(attendee.getByText(/out of \d+/)).toHaveCount(0);

    // After the reveal: show the final leaderboard.
    await page.goto('/admin');
    await card.getByRole('button', { name: 'Show the final leaderboard' }).click();
    await expect(card).toContainText('The leaderboard is shown');
    await attendee.goto('/leaderboard');
    await expect(attendee.getByText('These are the final points.')).toBeVisible();
    await phone.close();

    // Unfreeze: back to live, for the tests that follow.
    await card.getByText('Unfreeze…').click();
    await card.getByRole('button', { name: 'Yes, unfreeze the points' }).click();
    await expect(card.getByText('Counting live')).toBeVisible();
  });
});
