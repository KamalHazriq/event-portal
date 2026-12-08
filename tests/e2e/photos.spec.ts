import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

/**
 * Photo wall happy path: a phone shares a photo (shrunk in the browser), it
 * stays private until approved, then it is public and on the slideshow.
 */

const PIN = process.env.E2E_ADMIN_PIN ?? '246810';
const PHOTO = join(process.cwd(), 'scripts', 'demo-photos', 'demo-2.jpg');

async function signIn(page: Page): Promise<void> {
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('desk-test');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByRole('heading', { name: /^Good (morning|afternoon|evening)/, level: 1 }),
  ).toBeVisible();
}

test('the server refuses something that is not a photo', async ({ request }) => {
  const response = await request.post('/api/photos', {
    multipart: {
      image: {
        name: 'x.jpg',
        mimeType: 'image/jpeg',
        buffer: Buffer.from('<svg onload=alert(1)>'),
      },
      thumbnail: { name: 't.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('nope') },
    },
  });
  expect(response.status()).toBe(400);
  expect((await response.json()).problem).toBe('not-a-photo');
});

test('a caption is optional, and the X takes a photo off the list', async ({
  browser,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one run is enough');
  const phone = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await phone.goto('/photos');
  await phone.locator('input[type=file]').setInputFiles(PHOTO);
  await expect(phone.getByRole('img', { name: 'Photo 1 you chose' })).toBeVisible();
  await expect(phone.getByPlaceholder('Add a caption (optional)')).toBeVisible();
  // The X on the corner takes it off; choose it again and share with no caption.
  await phone.getByRole('button', { name: 'Remove photo 1' }).click();
  await expect(phone.getByRole('img', { name: 'Photo 1 you chose' })).toHaveCount(0);
  await phone.locator('input[type=file]').setInputFiles(PHOTO);
  await expect(phone.getByRole('img', { name: 'Photo 1 you chose' })).toBeVisible();
  await phone.getByRole('button', { name: 'Share this photo' }).click();
  await expect(phone.getByText(/Sent, waiting for approval|On the wall/).first()).toBeVisible({
    timeout: 20_000,
  });
  await phone.close();
});

test('the photo admin page and the zip need the PIN', async ({ page, request }) => {
  await page.goto('/admin/photos');
  await expect(page).toHaveURL(/\/admin\/sign-in/);
  expect((await request.get('/api/photos/zip')).status()).toBe(401);
});

test('a shared photo waits for approval, then reaches the slideshow', async ({
  browser,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Changes shared state, so runs once.');

  const caption = `E2E photo ${Math.random().toString(36).slice(2, 8)}`;
  const phone = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await phone.goto('/photos');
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

  const admin = await browser.newPage();
  await signIn(admin);
  await admin.goto('/admin/photos');
  const card = admin.locator('li', { hasText: caption });
  await expect(card).toBeVisible();
  const src = (await card.locator('img').getAttribute('src')) ?? '';
  const full = src.replace('?size=thumb', '');

  // Private while waiting.
  expect((await phone.request.get(full)).status()).toBe(404);

  await card.getByRole('button', { name: 'Approve' }).click();
  await expect(admin.locator('li', { hasText: caption })).toHaveCount(0);

  // Public once approved, and on the projector.
  const image = await phone.request.get(full);
  expect(image.status()).toBe(200);
  expect(image.headers()['content-type']).toBe('image/jpeg');
  await admin.goto('/screen/photos');
  await expect(admin.locator('img[src^="/api/photos/"]')).toBeVisible();

  // Opening a photo on the wall shows it over the page, not in a new tab, so
  // the installed app (which has no back button of its own) is never stuck.
  await phone.goto('/photos');
  await phone.getByRole('link', { name: `Open the photo: ${caption}` }).click();
  const viewer = phone.getByRole('dialog', { name: caption });
  await expect(viewer.getByRole('img', { name: caption })).toBeVisible();
  await expect(phone).toHaveURL(/\/photos/);
  await viewer.getByRole('button', { name: 'Close the photo' }).click();
  await expect(viewer).toBeHidden();
  // The phone's back button closes it too, and stays on the wall.
  await phone.getByRole('link', { name: `Open the photo: ${caption}` }).click();
  await expect(viewer).toBeVisible();
  await phone.goBack();
  await expect(viewer).toBeHidden();
  await expect(phone).toHaveURL(/\/photos/);

  const zip = await admin.request.get('/api/photos/zip');
  expect(zip.status()).toBe(200);
  expect(zip.headers()['content-type']).toBe('application/zip');
});
