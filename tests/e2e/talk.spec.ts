import { expect, test, type Page } from '@playwright/test';

import { asAttendee } from './as-attendee';

/**
 * Reactions and comments during talks, against the frozen test agenda:
 * the keynote runs 14:50 to 15:50 on Day 1 (2026-12-14).
 */

const PIN = process.env.E2E_ADMIN_PIN ?? '246810';
const DURING = '/session/d1-keynote?now=2026-12-14T15:10';
const BEFORE = '/session/d1-keynote?now=2026-12-14T13:00';

async function signIn(page: Page): Promise<void> {
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('talk-test');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByRole('heading', { name: /^Good (morning|afternoon|evening)/, level: 1 }),
  ).toBeVisible();
}

test('reactions are open during the talk, count at once, and reach the server', async ({
  page,
}) => {
  await page.goto(DURING);
  await expect(page.getByRole('heading', { name: 'React live' })).toBeVisible();
  const clap = page.getByRole('button', { name: /^Applause, \d+ so far$/ });
  await expect(clap).toBeEnabled();

  const before = Number((await clap.getAttribute('aria-label'))?.match(/\d+/)?.[0]);
  const sent = page.waitForResponse((r) => r.url().endsWith('/api/react'));
  await clap.click();
  expect((await sent).status()).toBe(200);
  await expect(clap).toHaveAttribute('aria-label', `Applause, ${before + 1} so far`);
});

test('reactions are closed before the talk starts', async ({ page, request }) => {
  await page.goto(BEFORE);
  await expect(page.getByText('Opens when the talk starts.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Applause/ })).toBeDisabled();

  // And the server agrees, whatever the page says.
  const response = await request.post('/api/react', {
    data: { sessionId: 'd1-keynote', kind: 'clap', now: '2026-12-14T13:00' },
  });
  expect(response.status()).toBe(409);
});

test('a comment waits for approval, then shows, can be liked, and reaches the projector', async ({
  page,
  browser,
}, testInfo) => {
  // The approval switch is shared by the whole portal, so only one project flips it.
  test.skip(testInfo.project.name !== 'desktop', 'one project at a time flips the shared switch');
  const text = `Loved the practical examples ${Date.now()}`;

  // Approval is off by default; this test is about the approval flow, so turn it on.
  const admin = await (await browser.newContext()).newPage();
  await signIn(admin);
  await admin.goto('/admin/comments');
  const approvalSwitch = admin.getByRole('button', { name: /Comments need approval/ });
  if (/off/.test((await approvalSwitch.textContent()) ?? '')) await approvalSwitch.click();
  await expect(admin.getByRole('button', { name: 'Comments need approval: on' })).toBeVisible();

  // An attendee posts, under the name they signed in with: there is no name box.
  await asAttendee(page);
  await page.goto('/session/d1-panel');
  await expect(page.getByLabel(/Your name/)).toHaveCount(0);
  // The name is the one signed in with: no name box and no "posted as" line to read.
  await expect(page.getByText(/^Posted as /)).toHaveCount(0);
  await page.getByRole('button', { name: 'Write a comment' }).click();
  await page.getByLabel('Your comment').fill(text);
  await page.getByRole('button', { name: 'Post comment' }).click();
  await expect(page.getByText(/waiting for the secretariat to approve it/)).toBeVisible();
  // The writer sees their own comment straight away, marked as waiting.
  const waiting = page.locator('li', { hasText: text });
  await expect(waiting).toContainText('Yours, waiting for approval');

  // Someone else does not see it until it is approved.
  const other = await (await browser.newContext()).newPage();
  await other.goto('/session/d1-panel');
  await expect(other.getByText(text)).toHaveCount(0);
  await other.close();

  // The secretariat approves it and puts it on the big screen.
  await admin.goto('/admin/comments?session=d1-panel&status=pending');
  const row = admin.locator('li', { hasText: text });
  await row.getByRole('button', { name: 'Approve' }).click();
  await expect(admin.locator('li', { hasText: text })).toHaveCount(0);
  await admin.getByRole('button', { name: 'Show comments on the big screen' }).click();

  // Now the room sees it, and can like it once.
  await page.goto('/session/d1-panel');
  await page.getByRole('button', { name: /^See all comments/ }).click();
  const mine = page.locator('li', { hasText: text });
  await expect(mine).toBeVisible();
  await mine.getByRole('button', { name: 'Like, 0 so far' }).click();
  await expect(page.locator('li', { hasText: text }).getByRole('button')).toHaveAccessibleName(
    'Like, 1 so far',
  );
  await expect(page.locator('li', { hasText: text }).getByRole('button')).toBeDisabled();

  await admin.goto('/screen/comments');
  await expect(admin.getByRole('heading', { name: 'What people are saying' })).toBeVisible();
  await expect(admin.getByText(text)).toBeVisible();
  await expect(admin.getByText('Scan to comment')).toBeVisible();

  // Put the default back: no approval.
  await admin.goto('/admin/comments');
  await admin.getByRole('button', { name: 'Comments need approval: on' }).click();
  await expect(admin.getByRole('button', { name: 'Comments need approval: off' })).toBeVisible();

  // With approval off (the default) the next comment shows at once, under the name.
  const straight = `Straight up ${Date.now()}`;
  await page.goto('/session/d1-panel');
  if (await page.getByRole('button', { name: 'Write a comment' }).isVisible()) {
    await page.getByRole('button', { name: 'Write a comment' }).click();
  }
  await page.getByLabel('Your comment').fill(straight);
  await page.getByRole('button', { name: 'Post comment' }).click();
  await expect(page.locator('li', { hasText: straight })).toBeVisible();
  await expect(page.locator('li', { hasText: straight })).not.toContainText('waiting for approval');
});

test('the quick starts fill in the comment box, and a bare start is not posted', async ({
  page,
}) => {
  await asAttendee(page);
  await page.goto('/session/d1-panel');
  // The box stays closed until asked for.
  await expect(page.getByLabel('Your comment')).toBeHidden();
  await page.getByRole('button', { name: 'Write a comment' }).click();
  const box = page.getByLabel('Your comment');
  await expect(box).toBeFocused();
  await page.getByRole('button', { name: 'I wish…' }).click();
  await expect(box).toHaveValue('I wish ');
  await expect(box).toBeFocused();
  // Another start replaces the first, keeping anything already typed.
  await box.pressSequentially('more examples');
  await page.getByRole('button', { name: 'I like the fact…' }).click();
  await expect(box).toHaveValue('I like the fact that more examples');
  // Only the opening words: asked to finish the sentence.
  await box.fill('I wonder ');
  await page.getByRole('button', { name: 'Post comment' }).click();
  await expect(page.getByText('Finish your sentence first.')).toBeVisible();
});

test('Home sends you straight to an open comment box on the talk', async ({ page }) => {
  await asAttendee(page);
  await page.goto('/session/d1-panel#comment-write');
  await expect(page.getByLabel('Your comment')).toBeVisible();
  await expect(page.getByLabel('Your comment')).toBeFocused();
});

test('the comments page needs the PIN', async ({ page }) => {
  await page.goto('/admin/comments');
  await expect(page).toHaveURL(/\/admin\/sign-in/);
});

test('two taps on Post comment in the same instant post it once', async ({ page }) => {
  const text = `Only once please ${Date.now()}`;
  await asAttendee(page);
  await page.goto('/session/d1-panel');
  if (await page.getByRole('button', { name: 'Write a comment' }).isVisible()) {
    await page.getByRole('button', { name: 'Write a comment' }).click();
  }
  await page.getByLabel('Your comment').fill(text);
  // Two sends before the first page has come back, as a fast double tap does.
  await page.evaluate(() => {
    const button = [...document.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Post comment',
    )!;
    button.click();
    button.click();
  });
  await expect(page.locator('li', { hasText: text }).first()).toBeVisible();
  await page.reload();
  await expect(page.locator('li', { hasText: text })).toHaveCount(1);
});
