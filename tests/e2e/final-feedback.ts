import { expect, test, type Page } from '@playwright/test';

const PIN = process.env.E2E_ADMIN_PIN ?? '246810';

/**
 * The final feedback is closed until the secretariat opens it on the Overview
 * page. This opens it (without the alert) from a separate secretariat
 * browser, so the test's own phone keeps who it is. Does nothing if it is open.
 */
export async function openFinalFeedback(page: Page): Promise<void> {
  const browser = page.context().browser();
  if (!browser) throw new Error('No browser.');
  const desk = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const admin = await desk.newPage();
  try {
    await admin.goto('/admin/sign-in');
    await admin.getByLabel('Which desk is this?').fill('final-feedback');
    await admin.getByLabel('Admin PIN').fill(PIN);
    await admin.getByRole('button', { name: 'Sign in' }).click();
    const card = admin.locator('section', {
      has: admin.getByRole('heading', { name: 'Final feedback' }),
    });
    await expect(card).toBeVisible();
    const opener = card.getByText('Open the final feedback…');
    if (await opener.isVisible()) {
      await opener.click();
      await card.getByLabel(/Also send an alert/).uncheck();
      await card.getByRole('button', { name: 'Yes, open it now' }).click();
    }
    await expect(card.getByRole('button', { name: 'Close it again' })).toBeVisible();
  } finally {
    await desk.close();
  }
}
