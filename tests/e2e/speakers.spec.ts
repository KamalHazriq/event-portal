import { expect, test } from '@playwright/test';

import { asAttendee } from './as-attendee';

test('the Speakers page groups speakers under each session', async ({ page }) => {
  await asAttendee(page, 'D10022');
  await page.goto('/agenda');
  await page.getByRole('link', { name: 'Meet the speakers' }).click();
  await expect(page).toHaveURL(/\/speakers$/);
  await expect(page.getByRole('heading', { name: 'Speakers', level: 1 })).toBeVisible();

  // Reza Aziz's full card sits under the first session they give.
  const panel = page.locator('article', {
    has: page.getByRole('heading', { name: 'Panel: leading through uncertainty' }),
  });
  await expect(panel.locator('#sp-cdio')).toContainText('Reza Aziz');

  // A later session points back to that card instead of repeating it.
  const strategy = page.locator('article', {
    has: page.getByRole('heading', { name: /^Strategy briefing/ }),
  });
  await expect(strategy.getByRole('link', { name: 'See their card above' }).first()).toBeVisible();

  await panel.getByRole('link', { name: 'Panel: leading through uncertainty' }).click();
  await expect(page).toHaveURL(/\/session\/d1-panel/);

  // The name on the session page leads back to the card.
  await page.getByRole('link', { name: 'Reza Aziz', exact: true }).click();
  await expect(page).toHaveURL(/\/speakers#sp-cdio$/);
});
