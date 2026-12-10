import { expect, test } from '@playwright/test';

/**
 * The test plan page, and "Clear test data". Clearing wipes what people did,
 * which every other test uses, so this runs last, in its own project.
 */

const PIN = process.env.E2E_ADMIN_PIN ?? '246810';

// The last test signs every desk out, so these run one after another, in order.
test.describe.configure({ mode: 'serial' });

test('tick the plan, and clear test data behind a typed word', async ({ page }) => {
  await page.goto('/admin/test-plan');
  await expect(page).toHaveURL(/\/admin\/sign-in/);
  await page.getByLabel('Which desk is this?').fill('desk-plan');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Test plan', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ready check' })).toBeVisible();
  await expect(page.getByText(/Secretariat PIN is/).first()).toBeVisible();

  // Both user types are there, and ticks survive a reload.
  await expect(page.getByRole('heading', { name: 'As an attendee, on a phone' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'As the secretariat, on a laptop and a phone' }),
  ).toBeVisible();
  const first = page.getByRole('checkbox').first();
  await expect(first).not.toBeChecked();
  await first.check();
  await expect(page.getByText(/^1 of \d+ done$/).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole('checkbox').first()).toBeChecked();
  await page.getByRole('button', { name: 'Clear all the ticks' }).click();
  await expect(page.getByRole('checkbox').first()).not.toBeChecked();

  // Someone is checked in, so there is something to clear.
  const everyone = (await (
    await page.request.get('/api/attendees/search?all=1&dayId=day-1')
  ).json()) as { results: { id: string }[] };
  expect(everyone.results.length).toBeGreaterThan(10);
  await page.request.post('/api/check-in', {
    data: { attendeeId: everyone.results[0]!.id, dayId: 'day-1', method: 'manual' },
  });

  // Not without the word.
  await page.getByLabel('Type CLEAR to confirm').first().fill('nope');
  await page.getByRole('button', { name: 'Clear all test data' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Type CLEAR' })).toBeVisible();

  await page.getByLabel('Type CLEAR to confirm').first().fill('clear');
  await page.getByRole('button', { name: 'Clear all test data' }).click();
  await expect(page.getByText('Cleared. The event starts from a clean slate.')).toBeVisible();

  // Activity is gone; the list is still there.
  const headcount = (await (await page.request.get('/api/headcount?dayId=day-1')).json()) as {
    total: { arrived: number };
  };
  expect(headcount.total.arrived).toBe(0);
  const after = (await (
    await page.request.get('/api/attendees/search?all=1&dayId=day-1')
  ).json()) as { results: unknown[] };
  expect(after.results.length).toBe(everyone.results.length);
});

test('every step has links, and they open in a new tab', async ({ page }) => {
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('plan-links');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.goto('/admin/test-plan');

  const nameTags = page.getByRole('link', { name: /^Name tags to print/ });
  await expect(nameTags).toHaveAttribute('href', '/admin/name-tags');
  await expect(nameTags).toHaveAttribute('target', '_blank');

  // Clicking one opens the page beside the plan, and does not tick the step.
  const [opened] = await Promise.all([page.context().waitForEvent('page'), nameTags.click()]);
  await opened.waitForLoadState();
  expect(new URL(opened.url()).pathname).toBe('/admin/name-tags');
  await expect(page.getByRole('checkbox').first()).not.toBeChecked();
});

test('a test participant can be added, found on My points, and removed; the test clock gives links', async ({
  page,
  browser,
}) => {
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('plan-tester');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.goto('/admin/test-plan');

  await page.getByRole('button', { name: 'Add a test participant' }).click();
  await expect(page.getByText('Test Participant is on the list.')).toBeVisible();
  await expect(page.getByText('Test Participant is still on the list')).toBeVisible();

  // An attendee phone finds them.
  const phone = await (await browser.newContext()).newPage();
  await phone.goto('/me');
  await phone.getByLabel('Your staff number').fill('TEST0001');
  await phone.getByRole('button', { name: 'Join' }).click();
  await expect(phone.getByText(/^You are in./)).toBeVisible();
  await expect(phone.getByText('Test Participant', { exact: true })).toBeVisible();

  // The test clock links pretend a moment during the chosen session.
  const session = page.getByRole('link', { name: /^This session/ });
  await expect(session).toHaveAttribute(
    'href',
    /\/session\/.+\?now=\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/,
  );

  await page.getByRole('button', { name: 'Remove the test participant' }).click();
  await expect(page.getByText(/Test Participant is off the list/)).toBeVisible();
  const later = await (await browser.newContext()).newPage();
  await later.goto('/me');
  await later.getByLabel('Your staff number').fill('TEST0001');
  await later.getByRole('button', { name: 'Join' }).click();
  await expect(later.getByText(/That staff number is not on the list/)).toBeVisible();
});

test('reset the leaderboard sign ins, then sign every desk out', async ({ page, browser }) => {
  // A phone joins the leaderboard by its staff number.
  const phone = await browser.newPage();
  await phone.goto('/me');
  await phone.getByLabel('Your staff number').fill('D10005');
  await phone.getByRole('button', { name: 'Join' }).click();
  await expect(phone.getByText(/^You are in./)).toBeVisible();

  // Desk one signs in; a second desk is signed in too.
  const signIn = async (p: typeof page, desk: string) => {
    await p.goto('/admin/sign-in');
    await p.getByLabel('Which desk is this?').fill(desk);
    await p.getByLabel('Admin PIN').fill(PIN);
    await p.getByRole('button', { name: 'Sign in' }).click();
    await expect(
      p.getByRole('heading', { name: /^Good (morning|afternoon|evening)/, level: 1 }),
    ).toBeVisible();
  };
  await signIn(page, 'desk-reset-1');
  const other = await (await browser.newContext()).newPage();
  await signIn(other, 'desk-reset-2');

  // Not without the box ticked.
  await page.goto('/admin/admins');
  await page.getByRole('button', { name: 'Sign every participant out' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Tick the box' })).toBeVisible();

  // Reset the leaderboard: the phone has to type its staff number again.
  await page.getByLabel('Yes, sign every participant phone out').check();
  await page.getByRole('button', { name: 'Sign every participant out' }).click();
  await expect(page.getByText(/phones? (was|were) signed out\. Each one types/)).toBeVisible();
  await phone.goto('/me');
  await expect(phone.getByLabel('Your staff number')).toBeVisible();

  // Sign every desk out: both desks need the PIN again.
  await page.getByLabel('Yes, sign every desk out').check();
  await page.getByRole('button', { name: 'Sign every desk out' }).click();
  await expect(page).toHaveURL(/\/admin\/sign-in\?out=all/);
  await expect(page.getByText('Every desk was signed out.')).toBeVisible();
  await other.goto('/admin');
  await expect(other).toHaveURL(/\/admin\/sign-in/);

  // The PIN itself still works.
  await signIn(page, 'desk-reset-1');
  await signIn(other, 'desk-reset-2');
});

test('clear everything except the photos needs the typed word, then clears', async ({ page }) => {
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('desk-clear');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByRole('heading', { name: /^Good (morning|afternoon|evening)/, level: 1 }),
  ).toBeVisible();

  await page.goto('/admin/admins');
  const form = page.locator('#clear-all');
  await form.getByLabel('Type CLEAR to confirm').fill('nope');
  await form.getByRole('button', { name: 'Clear everything except photos' }).click();
  await expect(page.locator('#clear-all').getByRole('alert')).toHaveText('Type CLEAR to confirm.');
  await page.locator('#clear-all').getByLabel('Type CLEAR to confirm').fill('clear');
  await page
    .locator('#clear-all')
    .getByRole('button', { name: 'Clear everything except photos' })
    .click();
  await expect(page.getByText(/^Cleared\. Everything starts again/)).toBeVisible();
});
