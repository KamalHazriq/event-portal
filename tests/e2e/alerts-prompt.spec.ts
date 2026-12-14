import { expect, test } from '@playwright/test';

import { asAttendee } from './as-attendee';

/**
 * The "turn on alerts" popup. Browser tests skip it unless they ask for it
 * (window.__alertsPrompt), so the rest of the suite is not interrupted.
 */
test('asks to turn on alerts once, and Not now waits until tomorrow', async ({ page }) => {
  await asAttendee(page, 'D10022');
  await page.addInitScript(() => {
    (window as unknown as { __alertsPrompt: boolean }).__alertsPrompt = true;
  });

  await page.goto('/agenda');
  const popup = page.getByRole('dialog', { name: 'Don’t miss a thing' });
  await expect(popup).toBeVisible({ timeout: 10_000 });
  await expect(popup.getByRole('button', { name: 'Turn on alerts' })).toBeVisible();
  await popup.getByRole('button', { name: 'Not now' }).click();
  await expect(popup).toBeHidden();

  // Not again on the next visit the same day.
  await page.goto('/agenda');
  await page.waitForTimeout(5_000);
  await expect(page.getByRole('dialog', { name: 'Don’t miss a thing' })).toBeHidden();
});
