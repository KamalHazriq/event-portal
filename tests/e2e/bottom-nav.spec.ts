import { expect, test } from '@playwright/test';

import { asAttendee } from './as-attendee';

/**
 * Some Xiaomi and Samsung browsers sometimes left a tap on the bottom bar
 * doing nothing. When a tap has not opened its page after a few seconds, the
 * bar loads that page directly. Here the in-app page change is made to hang.
 */
test('a bottom bar tap that hangs still opens the page', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'the bottom bar is a phone thing');
  await asAttendee(page);
  // Swallow the in-app page fetch for Agenda (and its prefetch), so the router never answers.
  await page.route(
    (url) => url.pathname === '/agenda' && url.searchParams.has('_rsc'),
    () => undefined,
  );
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Agenda' })
    .click();
  await expect(page).toHaveURL(/\/agenda$/, { timeout: 10_000 });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
