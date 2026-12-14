import { expect, test } from '@playwright/test';

/**
 * Points and the leaderboard. Uses the dummy attendee "Lailatul Zainal"
 * (staff number D10002) from config/attendees.sample.csv.
 */

const PIN = process.env.E2E_ADMIN_PIN ?? '246810';

test('a phone joins with its staff number, and sees its points', async ({ page }) => {
  await page.goto('/leaderboard');
  await expect(page.getByRole('heading', { name: 'Leaderboard', level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'Join the leaderboard' }).click();

  // The way in: the staff number alone.
  // A staff number that is not on the list does not get in.
  await page.getByLabel('Your staff number').fill('D99999');
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.getByText(/is not on the list/)).toBeVisible();
  await page.getByLabel('Your staff number').fill('D10002');
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.getByText(/^You are in./)).toBeVisible();
  await expect(page.getByText('Lailatul Zainal', { exact: true })).toBeVisible();
  await expect(page.getByText(/^points, number \d+ of \d+$/)).toBeVisible();

  // The leaderboard shows only their own place, quiz-show style.
  await page.getByRole('link', { name: 'See the leaderboard' }).click();
  const mine = page.getByRole('region', { name: 'Your place' });
  await expect(mine).toContainText('Lailatul Zainal, your points');
  await expect(mine.getByText(/^You are (joint )?#\d+ out of \d+$/)).toBeVisible();
  // The full list is only on the Secretariat's Points page and the big screen.
  await expect(page.getByRole('link', { name: /^Show everyone/ })).toHaveCount(0);

  // And signing out stops the phone counting for them.
  await page.getByRole('link', { name: 'How my points add up' }).click();
  await page.getByRole('button', { name: 'Not you? Sign out' }).click();
  await expect(page.getByText(/^Signed out./)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Join the leaderboard' })).toBeVisible();
});

test('the projector has a leaderboard view', async ({ page }) => {
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('screen-test');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByRole('heading', { name: /^Good (morning|afternoon|evening)/, level: 1 }),
  ).toBeVisible();

  await page.goto('/screen/leaderboard');
  await expect(page.getByRole('heading', { name: 'Leaderboard', exact: true })).toBeVisible();
  await expect(page.getByText('Scan to join', { exact: true })).toHaveCount(0);
});

// Shanti Fernandez (D10005) is one the demo seed leaves unlinked.
test('the Welcome page signs in by staff number only, on more than one device', async ({
  page,
  browser,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Changes shared state, so runs once.');

  // A number that is not on the list says so.
  await page.goto('/welcome?next=/agenda');
  await expect(page.getByLabel('Type your name')).toHaveCount(0);
  await page.getByLabel('Your staff number').fill('D99999');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(
    page.getByText('That staff number is not on the list.', { exact: false }),
  ).toBeVisible();

  // Capitals and spaces do not matter; it asks before signing in.
  await page.getByLabel('Your staff number').fill(' d10005 ');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Shanti Fernandez?')).toBeVisible();
  await page.getByRole('button', { name: 'Yes, that is me' }).click();
  await expect(page).toHaveURL(/:\d+\/agenda$/);

  // A second device with the same number gets in too.
  const other = await browser.newPage();
  await other.goto('/welcome?staff=D10005&next=/agenda');
  await other.getByRole('button', { name: 'Yes, that is me' }).click();
  await expect(other).toHaveURL(/:\d+\/agenda$/);
  await other.goto('/me');
  await expect(other.getByText('Shanti Fernandez', { exact: true })).toBeVisible();
  // Leave nothing linked behind, so the test can run again.
  await other.getByRole('button', { name: 'Not you? Sign out' }).click();
  await other.close();
  await page.goto('/me');
  await page.getByRole('button', { name: 'Not you? Sign out' }).click();
});
