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

    // One row for the group, in the list folded away until opened.
    await page.locator('#bonus-list > summary').click();
    const row = page.locator('#bonus li').filter({ hasText: REASON }).first();
    await expect(row).toContainText('2 people');
    await expect(row).toContainText('+7 each');

    // The table sorts by any column: the most bonus first.
    await page.getByRole('link', { name: 'Bonus' }).click();
    await expect(page).toHaveURL(/sort=bonus/);
    await expect(page.getByRole('columnheader', { name: /Bonus/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    );

    // The same people for the same reason again: nobody new, both left out.
    await prepareMorningWellness(page);
    const again = bulk(page).getByRole('alert');
    await expect(again).toContainText('Nobody new to give points to.');
    await expect(again).toContainText('Left out, already given for this reason (2)');
    await expect(again.getByRole('button', { name: /Yes, give/ })).toHaveCount(0);
    await again.getByRole('link', { name: 'Cancel' }).click();

    // Take the whole group back in one go.
    await page.locator('#bonus-list > summary').click();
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

    // The photo likes freeze with the points; Stage control says so.
    await page.goto('/admin/big-screen');
    await expect(page.getByText(/Likes are frozen with the points/)).toBeVisible();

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
    await page.goto('/admin/big-screen');
    await expect(page.getByText(/Tip: freeze the points on Overview/)).toBeVisible();
  });

  test('the final standings stay after unfreezing, and everyone can see them', async ({
    page,
    browser,
  }) => {
    await signIn(page);
    await page.goto('/admin');
    const final = page.locator('#final-leaderboard');
    // The freeze before was kept as the final standings.
    await expect(final).toContainText('Saved as at');
    await expect(final.getByText('Hidden', { exact: true })).toBeVisible();

    // Rebuilt for the last freeze (the time is filled in), then shown.
    await final.getByText('Rebuild them for another time…').click();
    await expect(final.getByLabel('Count everything done up to (event time)')).not.toHaveValue('');
    await final.getByRole('button', { name: 'Save as the final leaderboard' }).click();
    await expect(final).toContainText('Saved as at');
    await final.getByRole('button', { name: 'Show the final leaderboard to everyone' }).click();
    await expect(final.getByText('Shown to everyone')).toBeVisible();

    // Everyone sees the full list.
    const phone = await browser.newContext();
    const attendee = await phone.newPage();
    await asAttendee(attendee, 'D10040');
    await attendee.goto('/leaderboard');
    await expect(
      attendee.getByText('The final standings, as revealed at the closing.'),
    ).toBeVisible();
    await expect(attendee.getByRole('heading', { name: /^Everyone \(\d+\)$/ })).toBeVisible();
    // A podium for the top three, first place listed first.
    await expect(attendee.getByRole('heading', { name: 'Top 3' })).toBeVisible();
    await expect(attendee.getByRole('listitem', { name: /^Place 1: / })).toBeVisible();
    // A way straight down to this person's own row.
    const jump = attendee.getByRole('link', { name: 'Find me in the list' });
    if (await jump.count()) {
      await jump.click();
      await expect(attendee.locator('#me-row')).toBeInViewport();
    }
    await phone.close();

    // Hidden again, for the tests that follow.
    await final.getByRole('button', { name: 'Hide the final leaderboard' }).click();
    await expect(final.getByText('Hidden', { exact: true })).toBeVisible();
  });

  test('the leaders get their own most liked photos on the big screen', async ({ page }) => {
    await signIn(page);
    await page.goto('/admin/photos/leaders');
    await page.getByLabel('What the big screen calls them').fill('HODs and Chiefs');
    await page.getByLabel('Find people').fill('D10040');
    await page.getByRole('button', { name: 'Tick all shown' }).click();
    await page.getByRole('button', { name: 'Save the leaders' }).click();
    await expect(page.getByRole('status')).toContainText('Saved: 1 leader.');
    await expect(page.getByRole('heading', { name: 'Chosen now (1)' })).toBeVisible();
    // Kept ticked when the page opens again.
    await expect(page.getByText('1 ticked')).toBeVisible();

    // Stage control: Leaders only, all days.
    await page.goto('/admin/big-screen');
    const card = page.locator('section', { has: page.locator('#top-photos-h') });
    await card.getByLabel('Leaders only (1)').check();
    await card.getByRole('button', { name: 'Show all days' }).click();
    await expect(card).toContainText('On screen now: Top');
    await expect(card).toContainText('by HODs and Chiefs');

    // This leader shared no liked photos, and the screen says so by name.
    const screen = await page.context().newPage();
    await screen.goto('/screen');
    await expect(
      screen
        .getByText('No liked photos from HODs and Chiefs yet')
        .or(screen.getByRole('heading', { name: /Most Liked Photos? by HODs and Chiefs/ })),
    ).toBeVisible({ timeout: 15_000 });
    await screen.close();

    // Put things back: nobody chosen, everyone's photos, the welcome view.
    await page.goto('/admin/photos/leaders');
    await page.getByRole('button', { name: 'Untick all' }).click();
    await page.getByLabel('What the big screen calls them').fill('');
    await page.getByRole('button', { name: 'Save the leaders' }).click();
    await expect(page.getByRole('status')).toContainText('Saved: 0 leaders.');
    await page.goto('/admin/big-screen');
    await card.getByLabel('Everyone').check();
    await card.getByRole('button', { name: 'Show all days' }).click();
    await expect(card).not.toContainText('by HODs and Chiefs');
    await page
      .locator('form', { has: page.locator('input[name="view"][value="welcome"]') })
      .first()
      .getByRole('button')
      .click();
  });
});
