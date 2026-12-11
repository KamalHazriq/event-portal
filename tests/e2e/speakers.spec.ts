import { expect, test } from '@playwright/test';

import { asAttendee } from './as-attendee';

test('the Speakers page lists each speaker with their sessions', async ({ page }) => {
  await asAttendee(page, 'D10022');
  await page.goto('/agenda');
  await page.getByRole('link', { name: 'Meet the speakers' }).click();
  await expect(page).toHaveURL(/\/speakers$/);
  await expect(page.getByRole('heading', { name: 'Speakers', level: 1 })).toBeVisible();

  const cdio = page.locator('#sp-cdio');
  await expect(cdio.getByRole('heading', { name: 'Reza Aziz' })).toBeVisible();
  await cdio.getByRole('link', { name: /Panel: leading through uncertainty/ }).click();
  await expect(page).toHaveURL(/\/session\/d1-panel/);

  // The name on the session page leads back to the card.
  await page.getByRole('link', { name: 'Reza Aziz', exact: true }).click();
  await expect(page).toHaveURL(/\/speakers#sp-cdio$/);
});
