import { expect, test } from '@playwright/test';

import { asAttendee } from './as-attendee';

test('the agenda search finds sessions from every day, and the chips filter by kind', async ({
  page,
}) => {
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

  // A kind of session on its own: every card shown is that kind.
  await page.getByRole('button', { name: 'Meal', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Meal', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const cards = page.locator('.agenda-panel li[data-type]');
  await expect(cards.first()).toBeVisible();
  const kinds = await cards.evaluateAll((els) => els.map((el) => el.getAttribute('data-type')));
  expect(new Set(kinds)).toEqual(new Set(['meal']));
});
