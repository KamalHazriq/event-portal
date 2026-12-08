import { expect, test } from '@playwright/test';

/** Venue info: config driven; lines still to confirm are left out. */

test('the info page shows the settled details and hides unconfirmed ones', async ({ page }) => {
  // Not linked from the menus any more (kept short), but the page still works.
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Know before you go' })).toHaveCount(0);
  await page.goto('/info');
  await expect(page.getByRole('heading', { name: 'Know before you go', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Getting there' })).toBeVisible();
  await expect(page.getByText('Grand Ballroom, Level 2', { exact: true })).toBeVisible();
  // Only settled lines show: nothing reads "Coming soon" or "To confirm".
  await expect(page.getByText('Coming soon')).toHaveCount(0);
  await expect(page.getByText('To confirm')).toHaveCount(0);
});
