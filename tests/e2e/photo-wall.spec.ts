import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { asAttendee } from './as-attendee';
import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * The photo wall switches: approval off lets a photo straight onto the wall,
 * the projector layout can be changed, and a new photo pops up on the
 * screen. These change settings the whole portal shares, so they run in the
 * shared-switches project, after everything else, and put things back.
 */

const PIN = process.env.E2E_ADMIN_PIN ?? '246810';
const PHOTO = join(process.cwd(), 'scripts', 'demo-photos', 'demo-3.jpg');

async function signIn(page: Page): Promise<void> {
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('desk-wall');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByRole('heading', { name: /^Good (morning|afternoon|evening)/, level: 1 }),
  ).toBeVisible();
}

/** Sets approval on or off, whatever it was before. */
async function setApproval(page: Page, on: boolean): Promise<void> {
  await page.goto('/admin/photos');
  await page.getByText(/^Approval first: (on|off)\./).waitFor();
  const button = page.getByRole('button', { name: on ? 'Turn approval on' : 'Turn approval off' });
  if (await button.isVisible()) await button.click();
  await expect(page.getByText(`Approval first: ${on ? 'on' : 'off'}.`)).toBeVisible();
}

async function setLayout(page: Page, name: string): Promise<void> {
  await page.goto('/admin/photos');
  await page.getByText(/^Approval first: (on|off)\./).waitFor();
  const button = page.getByRole('button', { name, exact: true });
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
}

test('approval off, grid layout, and the new photo pop up', async ({ browser }) => {
  const desk = await browser.newContext();
  const admin = await desk.newPage();
  await signIn(admin);
  // Put the shared settings back even if a step below fails.
  try {
    await runWall(admin, browser);
  } finally {
    await setApproval(admin, true);
    await setLayout(admin, 'Slideshow');
  }
});

async function runWall(admin: Page, browser: Browser): Promise<void> {
  await setApproval(admin, false);
  await setLayout(admin, 'Scrolling wall');
  const show = admin.getByRole('button', { name: 'Show the photo wall now' });
  if (await show.isVisible()) await show.click();
  await expect(admin.getByText('The photo wall is on the big screen now.')).toBeVisible();

  const screen = await admin.context().newPage();
  await screen.setViewportSize({ width: 1280, height: 720 });
  await screen.goto('/screen');
  await expect(
    screen.locator('[data-layout="grid"]').or(screen.getByText('Share your photos')),
  ).toBeVisible({ timeout: 15_000 });

  // Longer than the old 120 character cut, so the whole caption has to survive.
  const caption = `Wall ${Math.random().toString(36).slice(2, 8)} ${'and the room sang along '.repeat(6)}end`;
  const phone = await browser.newPage({ viewport: { width: 375, height: 812 } });
  // The phone has no caption box; send one through the API so this photo can be found.
  const bytes = readFileSync(PHOTO);
  const sent = await phone.request.post('/api/photos', {
    multipart: {
      image: { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: bytes },
      thumbnail: { name: 'thumb.jpg', mimeType: 'image/jpeg', buffer: bytes },
      caption,
    },
  });
  expect(sent.status()).toBe(200);

  // The screen picks it up on its next refresh and shows it large first.
  const popup = screen.getByRole('status', { name: 'New photo on the wall' });
  await expect(popup).toBeVisible({ timeout: 15_000 });
  await expect(popup).toContainText(caption);
  await expect(popup).toBeHidden({ timeout: 15_000 });
  await expect(
    screen.locator('[data-layout="grid"] figure', { hasText: caption }).first(),
  ).toBeVisible();

  // On the phone: like the photo, then comment on it under a signed in name.
  await asAttendee(phone, 'D10016');
  await phone.goto('/photos');
  const card = phone.locator('li', { hasText: caption }).first();
  await card.getByRole('button', { name: /Like this photo, 0 so far/ }).click();
  const liked = card.getByRole('button', { name: /Liked this photo, 1 so far/ });
  await expect(liked).toHaveAttribute('aria-pressed', 'true');
  // A second tap takes the like back.
  await liked.click();
  await expect(card.getByRole('button', { name: /Like this photo, 0 so far/ })).toHaveAttribute(
    'aria-pressed',
    'false',
  );

  // Same person on a second phone: a like made there shows here, and can be taken back here.
  const second = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await asAttendee(second, 'D10016');
  await second.goto('/photos');
  const card2 = second.locator('li', { hasText: caption }).first();
  await card2.getByRole('button', { name: /Like this photo, 0 so far/ }).click();
  await expect(card2.getByRole('button', { name: /Liked this photo, 1 so far/ })).toBeVisible();
  await phone.reload();
  await card.getByRole('button', { name: /Liked this photo, 1 so far/ }).click();
  await expect(card.getByRole('button', { name: /Like this photo, 0 so far/ })).toBeVisible();
  await second.reload();
  await expect(card2.getByRole('button', { name: /Like this photo, 0 so far/ })).toBeVisible();
  await second.close();

  // The open photo shows the whole caption, and can move on to the next photo.
  await card.getByRole('link', { name: /^Open the photo/ }).click();
  const viewer = phone.locator('dialog[open]');
  await expect(viewer.getByText(caption)).toBeVisible();
  await expect(viewer.getByRole('button', { name: 'Previous photo' })).toBeDisabled();
  await viewer.getByRole('button', { name: 'Close the photo' }).click();

  // Comments open in a sheet over the page, the caption pinned at the top.
  await card.getByRole('link', { name: 'Comments, 0. Open the comments' }).click();
  const sheet = phone.locator('dialog[open]');
  await expect(sheet.getByRole('heading', { name: 'Comments' })).toBeVisible();
  await expect(sheet.getByText(caption)).toBeVisible();
  const comment = `Great shot ${Math.random().toString(36).slice(2, 6)}`;
  await sheet.getByLabel('Add a comment').fill(comment);
  await sheet.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(sheet.getByText(comment)).toBeVisible();
  await sheet.getByRole('button', { name: 'Close the comments' }).click();
  await expect(phone.locator('dialog[open]')).toHaveCount(0);
  // It stays after a reload, and the count on the card goes up.
  await phone.reload();
  await expect(card.getByRole('link', { name: 'Comments, 1. Open the comments' })).toBeVisible();

  // The open photo has the same comments button, and the comments slide up over it.
  await card.locator('a[data-photo-open]').click();
  const photoView = phone.locator('dialog[open]');
  await photoView.getByRole('button', { name: 'Comments, 1. Open the comments' }).click();
  await expect(phone.locator('dialog[open]')).toHaveCount(2);
  await phone.getByRole('button', { name: 'Close the comments' }).click();
  await expect(phone.locator('dialog[open]')).toHaveCount(1);
  await phone.getByRole('button', { name: 'Close the photo' }).click();
  await expect(phone.locator('dialog[open]')).toHaveCount(0);

  // The day chips: this photo was shared on the pretend day, so All and that day list it.
  await expect(phone.getByRole('navigation', { name: 'Photos by day' })).toBeVisible();
  await expect(phone.getByRole('link', { name: /^All \d+$/ })).toHaveAttribute(
    'aria-current',
    'page',
  );
  // A day chip changes the wall on the page itself and keeps the day in the address.
  const dayOne = phone.getByRole('link', { name: /^Day 1 \d+$/ });
  await dayOne.click();
  await expect(dayOne).toHaveAttribute('aria-current', 'page');
  await expect(phone).toHaveURL(/[?&]day=1/);
  await phone.getByRole('link', { name: /^All \d+$/ }).click();
  await expect(card).toBeVisible();
  // The sort changes the order on the page and keeps it in the address.
  await phone.getByLabel('Sort').selectOption('liked');
  await expect(phone).toHaveURL(/[?&]sort=liked/);
  await expect(card).toBeVisible();
}
