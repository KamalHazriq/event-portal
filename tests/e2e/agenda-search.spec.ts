import { expect, test } from '@playwright/test';

import { asAttendee } from './as-attendee';

test('the agenda search finds sessions from every day', async ({ page }) => {
  await asAttendee(page, 'D10023');
  await page.goto('/agenda');

  // A speaker's name finds their sessions on Day 1 and Day 2.
  await page.getByLabel('Search sessions, speakers or rooms').fill('reza');
  await expect(page.getByRole('status').filter({ hasText: 'from every day' })).toContainText(
    /\d+ sessions match/,
  );
  await expect(
    page.getByRole('link', { name: /Panel: leading through uncertainty/ }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: /Strategy briefing/ })).toBeVisible();

  await page.getByLabel('Search sessions, speakers or rooms').fill('zzzz');
  await expect(page.getByText('Nothing matches.')).toBeVisible();

  // Clearing goes back to the day.
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(page.getByLabel('Search sessions, speakers or rooms')).toHaveValue('');
});
