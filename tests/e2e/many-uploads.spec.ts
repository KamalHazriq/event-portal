import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

const PIN = process.env.E2E_ADMIN_PIN ?? '246810';

test('many posters and slides go up in one go', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one project is enough');
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('many-uploads');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: /^Good /, level: 1 })).toBeVisible();

  const picture = readFileSync('scripts/demo-photos/demo-1.jpg');
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');
  await page.goto('/admin/event-info?tab=resources#many');
  const box = page.locator('#many');
  await box.getByLabel('Files (choose many)').setInputFiles([
    { name: '10 - Report back Group Y.jpg', mimeType: 'image/jpeg', buffer: picture },
    { name: '9 - Report back Group X.jpg', mimeType: 'image/jpeg', buffer: picture },
    { name: 'scan.pdf', mimeType: 'application/pdf', buffer: pdf },
    { name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(8 * 1024 * 1024 + 1, 1) },
  ]);

  // Matched by name, in number order; the unknown one waits, the big one is refused.
  const goes = box.getByLabel(/^Where .* goes$/);
  await expect(goes.nth(0)).toHaveValue('poster:d2-report-back');
  await expect(box.getByRole('listitem').first()).toContainText('Group X');
  await expect(box.getByLabel('Where scan.pdf goes')).toHaveValue('');
  await expect(box.getByRole('checkbox', { name: /big\.pdf/ })).toBeDisabled();
  await expect(box.getByRole('button', { name: 'Upload 2 files' })).toBeVisible();

  await box.getByLabel('Where scan.pdf goes').selectOption('resource:res-breakout-outputs');
  await box.getByLabel('Name people see for scan.pdf').fill('Many uploads scan');
  await box.getByRole('button', { name: 'Upload 3 files' }).click();
  await expect(box.getByText('3 of 3 uploaded.')).toBeVisible();

  await page.goto('/recap');
  await expect(page.getByRole('button', { name: /Group X/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Group Y/ })).toBeVisible();

  // The file is open to attendees, and saving the list keeps its link.
  await page.goto('/admin/event-info?tab=resources');
  await page.getByRole('button', { name: 'Save the resources' }).click();
  await expect(page.getByText('Saved. It is live now.')).toBeVisible();
  await page.goto('/resources');
  await expect(page.locator('a[href^="/files/"]', { hasText: 'Many uploads scan' })).toHaveCount(1);

  // Choosing the same file again leaves it unticked, so nothing goes up twice.
  await page.goto('/admin/event-info?tab=resources#many');
  await box
    .getByLabel('Files (choose many)')
    .setInputFiles([
      { name: '9 - Report back Group X.jpg', mimeType: 'image/jpeg', buffer: picture },
    ]);
  await expect(box.getByText('A poster with this name is already there.')).toBeVisible();
  await expect(box.getByRole('checkbox', { name: /Group X/ })).not.toBeChecked();

  for (const name of ['Group X', 'Group Y', 'Many uploads scan']) {
    await page.getByRole('button', { name: `Remove ${name}`, exact: true }).click();
    await expect(page.getByRole('button', { name: `Remove ${name}`, exact: true })).toHaveCount(0);
  }
});

test('files picked before the page has finished loading still show', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one project is enough');
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('many-uploads');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: /^Good /, level: 1 })).toBeVisible();

  // Hold the scripts back, as a slow connection would.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/_next/static/**/*.js*', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/admin/event-info?tab=resources', { waitUntil: 'commit' });
  const box = page.locator('#many');
  await box
    .getByLabel('Files (choose many)')
    .setInputFiles([
      { name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
    ]);
  await expect(box.getByRole('listitem')).toHaveCount(0);
  release();
  await expect(box.getByLabel('Where scan.pdf goes')).toBeVisible();
});
