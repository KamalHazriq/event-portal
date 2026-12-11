import { expect, test } from '@playwright/test';

import { asAttendee } from './as-attendee';

test('the Speakers page groups speakers under each session as portrait cards', async ({ page }) => {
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

  // They show again under a later session, and a bio opens in a pop-up.
  const strategy = page.locator('article', {
    has: page.getByRole('heading', { name: /^Strategy briefing/ }),
  });
  await expect(strategy).toContainText('Reza Aziz');
  await panel.getByRole('button', { name: 'View profile: Reza Aziz' }).click();
  await expect(page.getByRole('dialog', { name: 'About Reza Aziz' })).toContainText(
    'Placeholder bio',
  );
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'About Reza Aziz' })).toBeHidden();

  await panel.getByRole('link', { name: 'Panel: leading through uncertainty' }).click();
  await expect(page).toHaveURL(/\/session\/d1-panel/);

  // The name on the session page leads back to the card.
  await page.getByRole('link', { name: 'Reza Aziz', exact: true }).click();
  await expect(page).toHaveURL(/\/speakers#sp-cdio$/);
});
