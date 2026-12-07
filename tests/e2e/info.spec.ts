import { expect, test } from '@playwright/test';

/** Know before you go: config driven, and unsettled lines read "Coming soon". */

test('the info page shows the details, with unconfirmed ones as coming soon', async ({ page }) => {
  // Not linked from the menus any more (kept short), but the page still works.
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Know before you go' })).toHaveCount(0);
  await page.goto('/info');
  await expect(page.getByRole('heading', { name: 'Know before you go', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Getting there' })).toBeVisible();
  await expect(page.getByText('Grand Ballroom, Level 2', { exact: true })).toBeVisible();
  await expect(page.getByText('Coming soon').first()).toBeVisible();
  // Placeholders until the secretariat adds them, and the general Q&A.
  await expect(page.getByText('Nearest surau')).toBeVisible();
  await expect(page.getByText('Floor plan')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'General Q&A' })).toBeVisible();
  await expect(page.getByText('To confirm')).toHaveCount(0);
});
