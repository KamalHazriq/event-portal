import { expect, test } from '@playwright/test';

/**
 * Module 1 happy path.
 *
 * The ?now= parameter pins the clock, so these tests pass whatever the real
 * date is. It only works while the dev server is running, or when
 * ALLOW_TIME_OVERRIDE is set, which is deliberate.
 */

const DURING_KEYNOTE = '2026-12-14T15:00';
const DURING_BREAKOUTS = '2026-12-15T11:00';
const BEFORE_THE_EVENT = '2026-11-04T09:00';

test('the home page shows the event and what is coming up', async ({ page }) => {
  await page.goto(`/?now=${BEFORE_THE_EVENT}`);

  await expect(page.getByRole('heading', { level: 1 })).toContainText('D&I Power Summit');
  await expect(page.getByText('Leading the energy transition together').first()).toBeVisible();

  // Before the event starts, the first session is the one to show.
  await expect(page.getByText('First up', { exact: true })).toBeVisible();
  await expect(page.getByText('Registration and light lunch').first()).toBeVisible();

  // The test mode banner has to be obvious, or a wrong clock looks like a bug.
  await expect(page.getByText('Test clock: pretending it is now')).toBeVisible();
});

test('the home page highlights the session happening now', async ({ page }) => {
  await page.goto(`/?now=${DURING_KEYNOTE}`);

  await expect(page.getByText('Happening now', { exact: true })).toBeVisible();
  await expect(page.getByText('Keynote: powering the nation through change').first()).toBeVisible();

  // And it says what follows.
  await expect(page.getByText(/^Next(, in \d+ min)?$/)).toBeVisible();
  await expect(page.getByText('Coffee break').first()).toBeVisible();
});

test('both parallel breakouts show as happening now', async ({ page }) => {
  await page.goto(`/?now=${DURING_BREAKOUTS}`);

  await expect(page.getByText('Happening now', { exact: true })).toBeVisible();
  await expect(page.getByText('Breakout A: delivery and reliability').first()).toBeVisible();
  await expect(page.getByText('Breakout B: digital and data').first()).toBeVisible();
  await expect(page.getByText('Breakout C: people and capability').first()).toBeVisible();
});

test('the agenda has a tab per day and keeps the pinned clock', async ({ page }) => {
  await page.goto(`/agenda?now=${DURING_KEYNOTE}`);

  await expect(page.getByRole('heading', { name: 'Agenda', level: 1 })).toBeVisible();

  const dayNav = page.getByRole('navigation', { name: 'Choose a day' });
  await expect(dayNav.getByRole('link', { name: /Day 1/ })).toBeVisible();
  await expect(dayNav.getByRole('link', { name: /Day 2/ })).toBeVisible();
  await expect(dayNav.getByRole('link', { name: /Day 3/ })).toBeVisible();

  // Day 1 is selected because the pinned clock is on Day 1.
  await expect(dayNav.getByRole('link', { name: /Day 1/ })).toHaveAttribute('aria-current', 'page');

  await dayNav.getByRole('link', { name: /Day 2/ }).click();

  // The tabs say Day 2; the heading under them is the date.
  await expect(page.getByRole('heading', { name: /15 December/ })).toBeVisible();
  await expect(page.getByText('Breakout A: delivery and reliability')).toBeVisible();
  // The override must survive the tap, or clicking around resets the clock.
  await expect(page).toHaveURL(/now=/);
});

test('a session page shows times, speakers and the Slido link', async ({ page }) => {
  await page.goto(`/session/d1-keynote?now=${DURING_KEYNOTE}`);

  await expect(
    page.getByRole('heading', { name: 'Keynote: powering the nation through change', level: 1 }),
  ).toBeVisible();

  await expect(page.getByText('Mon 14 Dec, 2:50 pm to 3:50 pm')).toBeVisible();
  // Every talk is in the same hall, so only meals show a room.
  await expect(page.getByText('Grand Ballroom', { exact: true })).toHaveCount(0);

  // The speaker has a card of their own; there is no long objectives list.
  await expect(page.getByRole('heading', { name: 'Speaker', exact: true })).toBeVisible();
  await expect(page.getByText(/Group Chief Executive Officer/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What you will walk away with' })).toHaveCount(0);

  // Q&A runs on Slido for this event, with the link coming from config.
  const slido = page.getByRole('main').getByRole('link', { name: 'Join Slido' });
  await expect(slido).toBeVisible();
  await expect(slido).toHaveAttribute('href', /sli\.do/);
  await expect(page.getByRole('main').getByText('#POWER2026')).toBeVisible();

  // It is live right now, so it says so. No "minutes left": a talk held over
  // in Live control would show a wrong count.
  await expect(page.getByText('Happening now')).toBeVisible();
  await expect(page.getByText(/minutes left/)).toHaveCount(0);
});

test('a session with no Q&A does not show a Slido button', async ({ page }) => {
  await page.goto('/session/d1-registration');

  await expect(page.getByRole('heading', { name: 'Registration and light lunch' })).toBeVisible();
  // The top bar may offer Slido for the whole event; the session itself does not.
  await expect(page.getByRole('main').getByRole('link', { name: 'Join Slido' })).toHaveCount(0);
});

test('you can walk from one session to the next', async ({ page }) => {
  await page.goto('/session/d1-opening');

  await page.getByRole('link', { name: /^Next /i }).click();
  await expect(
    page.getByRole('heading', { name: 'Ice breaker: who is in the room', level: 1 }),
  ).toBeVisible();

  await page.getByRole('link', { name: /^Previous /i }).click();
  await expect(
    page.getByRole('heading', { name: 'Welcome and opening remarks', level: 1 }),
  ).toBeVisible();
});

test('the resources page lists the take aways', async ({ page }) => {
  await page.goto('/resources');

  await expect(page.getByRole('heading', { name: 'Resources', level: 1 })).toBeVisible();

  const slides = page.getByRole('link', { name: /Summit slide pack/ });
  await expect(slides).toBeVisible();
  // External links must not hand the referrer or window over.
  await expect(slides).toHaveAttribute('rel', /noopener/);
  await expect(slides).toHaveAttribute('target', '_blank');
});

test('an unknown session shows a friendly page, not an error', async ({ page }) => {
  const response = await page.goto('/session/does-not-exist');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'We cannot find that session' })).toBeVisible();
});

test('the main navigation works and marks the current page', async ({ page }) => {
  await page.goto('/');

  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');

  await nav.getByRole('link', { name: 'Agenda' }).click();
  await expect(page.getByRole('heading', { name: 'Agenda', level: 1 })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Agenda' })).toHaveAttribute('aria-current', 'page');

  await nav.getByRole('link', { name: 'Resources' }).click();
  await expect(page.getByRole('heading', { name: 'Resources', level: 1 })).toBeVisible();
});

test('nothing on the page reaches an external service', async ({ page }) => {
  const offSite: string[] = [];

  page.on('request', (request) => {
    const url = new URL(request.url());
    const local = url.hostname === '127.0.0.1' || url.hostname === 'localhost';
    if (!local && url.protocol.startsWith('http')) offSite.push(request.url());
  });

  await page.goto('/');
  await page.goto('/agenda');
  await page.goto('/session/d1-keynote');
  await page.goto('/resources');
  await page.waitForLoadState('networkidle');

  // Brief hard rule 1: no AI, no analytics, no tracking, no external calls.
  expect(offSite).toEqual([]);
});

test('the phone layout does not scroll sideways at 375 px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`/?now=${DURING_BREAKOUTS}`);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('the portal can be added to a home screen', async ({ request }) => {
  const response = await request.get('/manifest.webmanifest');
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest.display).toBe('standalone');
  expect(manifest.start_url).toBe('/');
  expect(manifest.icons.length).toBeGreaterThan(0);
});

test('the test clock set on this device follows every attendee page', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'One run is enough.');
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('clock-test');
  await page.getByLabel('Admin PIN').fill(process.env.E2E_ADMIN_PIN ?? '246810');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByRole('heading', { name: /^Good (morning|afternoon|evening)/, level: 1 }),
  ).toBeVisible();
  await page.goto('/admin/test-plan');
  await page.getByRole('button', { name: 'Day 1, after it ends' }).click();
  await expect(page.getByText('This device now pretends it is that time.')).toBeVisible();

  // No ?now= anywhere: the pages follow the device clock by themselves.
  for (const path of ['/', '/agenda']) {
    await page.goto(path);
    await expect(page.getByText('Test clock: pretending it is now')).toBeVisible();
  }
  await page.getByRole('button', { name: 'Back to real time' }).click();
  // The button leads home, and this device stops pretending.
  await expect(page).toHaveURL(/127\.0\.0\.1:\d+\/$/);
  // When the test server itself runs on a pretend time (DEV_FAKE_NOW), the
  // notice stays for that, so check this device's own clock is gone instead.
  const serverPretends = Boolean(process.env.DEV_FAKE_NOW);
  for (const path of ['/', '/agenda']) {
    await page.goto(path);
    await expect(page.getByRole('button', { name: 'Back to real time' })).toHaveCount(0);
    await expect(page.getByText('Only this device pretends.')).toHaveCount(0);
    if (!serverPretends) {
      await expect(page.getByText('Test clock: pretending it is now')).toHaveCount(0);
    }
  }
});
