import { expect, test } from '@playwright/test';

const PIN = process.env.E2E_ADMIN_PIN ?? '246810';

test('a server error shows on the Overview page, and the list can be cleared', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one run is enough');
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('errors');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByRole('heading', { name: /^Good (morning|afternoon|evening)/, level: 1 }),
  ).toBeVisible();

  await expect(page.getByText('Server errors', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Send a test error' }).click();
  await expect(page.getByText(/Test error from the Secretariat\. Safe to ignore\./)).toBeVisible();
  await expect(page.getByText(/^\d+ in the last hour\.$/)).toBeVisible();

  await page.getByRole('button', { name: 'Clear the list' }).click();
  await expect(page.getByText(/Test error from the Secretariat/)).toBeHidden();
});
