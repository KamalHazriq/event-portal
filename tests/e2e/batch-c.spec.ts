import { expect, test, type Page } from '@playwright/test';

import { readXlsx } from '../../src/lib/xlsx/read';

import { asAttendee } from './as-attendee';
import { openFinalFeedback } from './final-feedback';

const PIN = process.env.E2E_ADMIN_PIN ?? '246810';

async function signIn(page: Page): Promise<void> {
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('batch-c');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByRole('heading', { name: /^Good (morning|afternoon|evening)/, level: 1 }),
  ).toBeVisible();
}

test('the projector can show a feedback QR, and the welcome says to scan', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one run is enough');
  await signIn(page);
  await page.goto('/screen/feedback');
  await expect(page.getByText('Scan to give feedback')).toBeVisible();
  await page.goto('/screen/welcome');
  await expect(page.getByText('Scan to access the portal')).toBeVisible();
});

test('live control starts on the printed times, with the agenda as a suggestion', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one run is enough');
  await signIn(page);
  await page.goto('/admin/live');
  await expect(page.getByRole('heading', { name: /^On now/ })).toBeVisible();
  await expect(page.getByText('Auto: printed times')).toBeVisible();
  // Only today's sessions can be put on, and the test agenda is not on today.
  await expect(
    page.getByText(/No sessions today|Nothing on right now|That was the last session today/),
  ).toBeVisible();
});

test('the whole-event form has the extra questions and takes a name from the sign in', async ({
  page,
}) => {
  await page.goto('/');
  await openFinalFeedback(page);
  await asAttendee(page, 'D10014');
  await page.goto('/feedback/event');
  await expect(page.getByRole('heading', { name: /Your ratings/ })).toBeVisible();
  await expect(page.getByText('Share your special memories from the summit')).toBeVisible();
  await expect(page.getByText('Would you recommend this summit to a colleague?')).toHaveCount(0);
  await expect(page.getByText(/Sent as /)).toBeVisible();
});

test('a person can be given early-arrival times, and the department table is gone', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one run is enough');
  await signIn(page);
  await page.goto('/admin/points#attendance');
  await expect(page.getByRole('heading', { name: 'Attendance points, each day' })).toBeVisible();
  await page.goto('/leaderboard');
  await expect(page.getByRole('heading', { name: 'Departments' })).toHaveCount(0);
});

test('the screensaver plays riddles, and the screen can be handed over to slides', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one run is enough');
  await signIn(page);
  await page.goto('/admin/screensaver');
  await expect(page.getByRole('heading', { name: 'Screensaver', level: 1 })).toBeVisible();
  // A ready-made pack adds its riddles, and then has nothing left to add.
  await expect(page.getByRole('heading', { name: 'Ready-made templates' })).toBeVisible();
  const add = page.getByRole('button', { name: /^Add \d+ riddles$/ }).first();
  if (await add.isVisible()) {
    await add.click();
    await expect(page.getByRole('button', { name: 'All added' }).first()).toBeVisible();
  }
  // The riddle editor has a question box and an answer box per riddle.
  await expect(page.getByLabel('Riddle 1 question')).not.toHaveValue('');
  await expect(page.getByLabel('Riddle 1 answer')).not.toHaveValue('');
  await page.goto('/screen/loop');
  await expect(page.getByText('Teka-teki')).toBeVisible();
  await page.goto('/screen/slides');
  await expect(page.getByText('Handed over to slides')).toBeAttached();
});

test('the test plan opens on the short must-pass list, with the full list one press away', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one run is enough');
  await signIn(page);
  await page.goto('/admin/test-plan');
  const must = page.getByRole('button', { name: /^Must-pass list \(\d+\)$/ });
  await expect(must).toHaveAttribute('aria-pressed', 'true');
  const short = await page.getByRole('checkbox').count();
  await page.getByRole('button', { name: /^Full list \(\d+\)$/ }).click();
  expect(await page.getByRole('checkbox').count()).toBeGreaterThan(short);
});

test('a phone that loses the connection is told so, and is told when it is back', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one run is enough');
  await page.goto('/agenda');
  await page.context().setOffline(true);
  await expect(page.getByRole('status').filter({ hasText: 'You are offline' })).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.getByRole('status').filter({ hasText: 'You are offline' })).toHaveCount(0);
});

test('the secretariat edits the Did you know facts, then goes back to the built-in ones', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one run is enough');
  await signIn(page);
  await page.goto('/admin/facts');
  await expect(page.getByRole('heading', { name: 'Did you know', level: 1 })).toBeVisible();
  const first = page.getByLabel('Fact 1', { exact: true });
  await first.fill('E2E fact: the summit runs on coffee.');
  await page.getByRole('button', { name: 'Save the facts' }).click();
  await expect(page.getByText('Saved. Home shows them now.')).toBeVisible();
  await expect(page.getByLabel('Fact 1', { exact: true })).toHaveValue(
    'E2E fact: the summit runs on coffee.',
  );
  // The Excel download carries the edited list, text only.
  const response = await page.request.get('/api/trivia/export');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-disposition']).toMatch(/did-you-know-.*\.xlsx/);
  const [sheet] = readXlsx(Buffer.from(await response.body()));
  expect(sheet?.rows[0]).toEqual(['no', 'topic', 'fact']);
  expect(sheet?.rows[1]?.[2]).toBe('E2E fact: the summit runs on coffee.');
  await expect(page.getByRole('link', { name: 'Download as Excel' })).toBeVisible();
  await page.getByRole('button', { name: 'Use the built-in facts again' }).click();
  await expect(page.getByText('Back to the built-in facts.')).toBeVisible();
});
