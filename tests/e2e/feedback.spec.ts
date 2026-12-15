import { expect, test, type Page } from '@playwright/test';

import { asAttendee } from './as-attendee';
import { openFinalFeedback } from './final-feedback';

/**
 * Module 5 happy path.
 *
 * Each test uses its own browser context, so each one is a fresh "phone" with
 * no device cookie. That is what makes the one answer per device rule
 * testable.
 */

const PIN = process.env.E2E_ADMIN_PIN ?? '246810';

/** A session that asks for feedback in the shipped config. */
const SESSION_FORM = 'd1-keynote';

async function signIn(page: Page): Promise<void> {
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('desk-test');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByRole('heading', { name: /^Good (morning|afternoon|evening)/, level: 1 }),
  ).toBeVisible();
}

test.describe('a session feedback form', () => {
  test('takes stars only, then says thank you', async ({ page }) => {
    await asAttendee(page);
    await page.goto(`/feedback/${SESSION_FORM}`);

    await expect(page.getByRole('heading', { level: 1 })).toContainText('Keynote');
    await expect(page.getByRole('group', { name: 'How was this session?' })).toBeVisible();

    // A session asks for stars only: no comment box.
    await expect(page.getByLabel(/Any comments/)).toHaveCount(0);
    await page.getByRole('radio', { name: '4 stars' }).check();
    await page.getByRole('button', { name: 'Send feedback' }).click();

    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  });

  test('can be rated with the stars right on the session page', async ({ page }) => {
    await asAttendee(page, 'D10013');
    await page.goto(`/session/${SESSION_FORM}`);
    const rate = page.getByRole('region', { name: 'Rate this session' });
    await rate.getByRole('radio', { name: '5 stars' }).check();
    await rate.getByRole('button', { name: 'Send' }).click();
    await expect(page).toHaveURL(new RegExp(`/session/${SESSION_FORM}`));
    await expect(page.getByText('Thank you. Your rating is in.')).toBeVisible();
  });

  test('refuses a second answer from the same phone', async ({ page }) => {
    await asAttendee(page);
    await page.goto(`/feedback/${SESSION_FORM}`);
    await page.getByRole('radio', { name: '5 stars' }).check();
    await page.getByRole('button', { name: 'Send feedback' }).click();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();

    // Coming back to the form says so rather than offering it again.
    await page.goto(`/feedback/${SESSION_FORM}`);
    await expect(
      page.getByRole('heading', { name: 'You have already answered this one' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send feedback' })).toHaveCount(0);
  });

  test('the browser stops a submission with no rating', async ({ page }) => {
    await asAttendee(page);
    await page.goto(`/feedback/${SESSION_FORM}`);

    await page.getByRole('button', { name: 'Send feedback' }).click();

    // Still on the form, because the radios are required.
    await expect(page.getByRole('button', { name: 'Send feedback' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toHaveCount(0);
  });

  test('a form that is not in the config is not found', async ({ page }) => {
    const response = await page.goto('/feedback/not-a-real-session');
    expect(response?.status()).toBe(404);
  });

  test('a session that does not ask for feedback has no form', async ({ page }) => {
    // The Day 1 coffee break has feedbackEnabled false.
    const response = await page.goto('/feedback/d1-break-pm');
    expect(response?.status()).toBe(404);
  });
});

test.describe('the whole event form', () => {
  // Closed until the secretariat opens it on the Overview page.
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await openFinalFeedback(page);
  });

  test('needs the stars and both picks, keeps the written ones optional, then thanks', async ({
    page,
  }) => {
    await asAttendee(page);
    await page.goto('/feedback/event');

    const stars = (question: string, n: number) =>
      page
        .getByRole('group', { name: question })
        .getByRole('radio', { name: `${n} star` })
        .check();

    await stars('Overall, how was the summit?', 5);
    await stars('How useful was the content for your work?', 4);
    await stars('How well was the summit organised?', 5);
    // One star question left blank: the browser holds the form back.
    await page.getByRole('button', { name: 'Send feedback' }).click();
    await expect(page.getByRole('heading', { name: /Your ratings/ })).toBeVisible();

    await stars('How were the venue, food and facilities?', 3);
    await page.getByRole('radio', { name: /Day 2/ }).check();
    await page
      .getByRole('group', { name: 'Which session was the most useful?' })
      .getByRole('radio', { name: 'Keynote: powering the nation through change' })
      .check();
    await page.getByLabel('What can be improved?').fill('Longer breaks between sessions.');
    await page.getByLabel('Share your special memories from the summit').fill('Talent night.');
    await page.getByRole('button', { name: 'Send feedback' }).click();

    await expect(page.getByRole('heading', { name: /^Thank you/ })).toBeVisible();
    await expect(page.getByText(/making the D&I Power Summit a memorable one/)).toBeVisible();
  });

  test('the secretariat can add a team photo to the thank-you screen', async ({ page }) => {
    await signIn(page);
    await page.goto('/admin/feedback/event');
    await page
      .locator('#thanks-photo input[type="file"]')
      .setInputFiles('scripts/demo-photos/demo-1.jpg');
    await page.locator('#thanks-photo').getByRole('button', { name: 'Upload' }).click();
    await expect(page.getByText('Photo saved.')).toBeVisible();

    await page.goto('/feedback/event?state=thanks');
    await expect(page.getByRole('img', { name: 'The Secretariat team' })).toBeVisible();

    await page.goto('/admin/feedback/event');
    await page.getByRole('button', { name: 'Remove the photo' }).click();
    await expect(page.getByText('Photo removed.')).toBeVisible();
  });
});

test.describe('names', () => {
  test('nothing is anonymous: the answer carries the signed in name', async ({ page }) => {
    // Not signed in: asked to find a name first, with no form.
    await page.goto(`/feedback/${SESSION_FORM}`);
    await expect(page.getByRole('link', { name: 'Find my name' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send feedback' })).toHaveCount(0);

    await asAttendee(page);
    await page.goto(`/feedback/${SESSION_FORM}`);
    await expect(page.getByText(/^Sent as /)).toBeVisible();
    await expect(page.getByLabel('Your name (optional)')).toHaveCount(0);
    await page.getByRole('radio', { name: '3 stars' }).check();
    await page.getByRole('button', { name: 'Send feedback' }).click();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  });
});

test.describe('the secretariat view', () => {
  test('shows results per session, which is the module done when', async ({ page }) => {
    await asAttendee(page);
    // Leave an answer first so there is something to look at.
    await page.goto(`/feedback/${SESSION_FORM}`);
    await page.getByRole('radio', { name: '5 stars' }).check();
    await page.getByRole('button', { name: 'Send feedback' }).click();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();

    await signIn(page);
    await page.goto('/admin/feedback');

    await expect(page.getByRole('heading', { name: 'Feedback', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Forms' })).toBeVisible();

    await page.getByRole('link', { name: 'Keynote: powering the nation through change' }).click();

    await expect(page.getByRole('heading', { level: 1 })).toContainText('Keynote');
  });

  test('is shut to anyone not signed in', async ({ page }) => {
    await page.goto('/admin/feedback');
    await expect(page.getByRole('heading', { name: 'Secretariat sign in' })).toBeVisible();
  });

  test('closing a form stops it taking answers', async ({ page }) => {
    await signIn(page);
    await page.goto('/admin/feedback');

    // Close the whole event form.
    const row = page.locator('li', { hasText: 'About Power Summit' }).first();
    await row.getByRole('button', { name: 'Close this form' }).click();
    await expect(row.getByRole('button', { name: 'Closed, reopen it' })).toBeVisible();

    // An attendee now sees that it is not open, and Home has no button to it.
    await page.context().clearCookies();
    await page.goto('/feedback/event');
    await expect(page.getByRole('heading', { name: 'Not open yet' })).toBeVisible();

    // The Overview page opens it again (here without the alert to every phone).
    await signIn(page);
    const card = page.locator('section', {
      has: page.getByRole('heading', { name: 'Final feedback' }),
    });
    await expect(card.getByText('Not open yet')).toBeVisible();
    await card.getByText('Open the final feedback…').click();
    await card.getByLabel(/Also send an alert/).uncheck();
    await card.getByRole('button', { name: 'Yes, open it now' }).click();
    await expect(card.getByRole('button', { name: 'Close it again' })).toBeVisible();
    await expect(card.getByText('Open', { exact: true })).toBeVisible();
  });
});

test('the feedback pages reach nothing outside this machine', async ({ page }) => {
  await page.goto('/');
  await openFinalFeedback(page);
  const offSite: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    const local = url.hostname === '127.0.0.1' || url.hostname === 'localhost';
    if (!local && url.protocol.startsWith('http')) offSite.push(request.url());
  });

  await page.goto('/feedback/event');
  await page.goto(`/feedback/${SESSION_FORM}`);
  await page.waitForLoadState('networkidle');

  expect(offSite).toEqual([]);
});
