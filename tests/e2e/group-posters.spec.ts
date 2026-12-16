import { expect, test, type Page } from '@playwright/test';

const PIN = process.env.E2E_ADMIN_PIN ?? '246810';

async function signIn(page: Page): Promise<void> {
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('group-posters');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByRole('heading', { name: /^Good (morning|afternoon|evening)/, level: 1 }),
  ).toBeVisible();
}

/** Uploads a picture as one more poster for the report back session, with a name. */
async function addPoster(page: Page, name: string): Promise<void> {
  await page.goto('/admin/event-info?tab=resources&for=poster:d2-report-back#upload');
  const form = page.locator('form', { has: page.locator('select[name="for"]') });
  await form.locator('input[type="file"]').setInputFiles('scripts/demo-photos/demo-1.jpg');
  await form.getByLabel('Title').fill(name);
  await expect(form.getByLabel('Add it to')).toHaveValue('poster:d2-report-back');
  await form.getByRole('button', { name: 'Upload' }).click();
  await expect(page.getByRole('link', { name })).toBeVisible();
}

test('one session can carry a named poster per group', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one project is enough');
  await signIn(page);
  await addPoster(page, 'Group A: Data for all');
  await addPoster(page, 'Group B: Safer apps');

  // The Recap page shows both, each under its own name with the session below.
  await page.goto('/recap');
  await expect(page.getByRole('button', { name: /Group A: Data for all/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Group B: Safer apps/ })).toBeVisible();

  // The Agenda page lists them, so a name can be corrected there.
  await page.goto('/admin/agenda');
  await expect(
    page.locator('input[name="morePosterLabel"][value="Group B: Safer apps"]'),
  ).toHaveCount(1);

  // Removing the files takes them off the session again.
  await page.goto('/admin/event-info?tab=resources');
  for (const name of ['Group A: Data for all', 'Group B: Safer apps']) {
    await page.getByRole('button', { name: `Remove ${name}` }).click();
    await expect(page.getByRole('button', { name: `Remove ${name}` })).toHaveCount(0);
  }
  await page.goto('/recap');
  await expect(page.getByRole('button', { name: /Group A: Data for all/ })).toHaveCount(0);
});
