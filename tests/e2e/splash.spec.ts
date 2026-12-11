import { expect, test } from '@playwright/test';

import { asAttendee } from './as-attendee';

/**
 * The opening splash. Browser tests skip it unless they ask for it
 * (window.__splash), so the rest of the suite is not slowed down.
 */
test('the splash shows once per visit, then goes by itself', async ({ page, context }) => {
  await asAttendee(page, 'D10021');
  await page.addInitScript(() => {
    (window as unknown as { __splash: boolean }).__splash = true;
  });

  await page.goto('/');
  const splash = page.locator('#splash');
  await expect(splash).toBeVisible();
  await expect(splash).toContainText('Power Summit');
  await expect(splash).toContainText('Designed and developed by the test team');
  // It fades on its own after about two seconds.
  await expect(splash).toBeHidden({ timeout: 8000 });

  // The same credit sits at the foot of Home.
  await expect(page.getByText('Designed and developed by the test team')).toBeVisible();

  // Not again on the next page in the same visit.
  await page.goto('/agenda');
  await expect(page.getByRole('heading', { name: 'Agenda', level: 1 })).toBeVisible();
  await expect(page.locator('#splash')).toBeHidden();

  // A tap skips it, in a fresh tab.
  const second = await context.newPage();
  await second.addInitScript(() => {
    (window as unknown as { __splash: boolean }).__splash = true;
  });
  await second.goto('/');
  await expect(second.locator('#splash')).toBeVisible();
  await second.locator('#splash').click();
  await expect(second.locator('#splash')).toBeHidden({ timeout: 2000 });
  await second.close();
});

test('the splash never shows on the Welcome page', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __splash: boolean }).__splash = true;
  });
  await page.goto('/welcome');
  await expect(page.locator('#main')).toBeVisible();
  await expect(page.locator('#splash')).toBeHidden();
});
