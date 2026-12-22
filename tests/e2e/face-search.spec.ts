import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

/**
 * Face search (test feature, on here through ALLOW_FACE_SEARCH). The face
 * model itself is not run: the faces are sent as numbers, the way the
 * browser would, so the test is quick and needs no photos of real people.
 */

const PIN = process.env.E2E_ADMIN_PIN ?? '246810';
const PHOTO = join(process.cwd(), 'scripts', 'demo-photos', 'demo-3.jpg');

const face = (seed: number) =>
  Array.from({ length: 512 }, (_, i) => Math.sin(seed * 31 + i * (seed + 1)));

async function signIn(page: Page): Promise<void> {
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('desk-faces');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByRole('heading', { name: /^Good (morning|afternoon|evening)/, level: 1 }),
  ).toBeVisible();
}

test('keeps faces only for the secretariat, finds the photo, and deletes every face', async ({
  browser,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one run is enough');

  // Only the secretariat can read faces in.
  expect((await request.get('/api/faces/index')).status()).not.toBe(200);
  expect((await request.post('/api/faces/search', { data: { descriptor: [1, 2] } })).status()).toBe(
    400,
  );

  // A phone shares a photo; the secretariat approves it.
  const phone = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await phone.goto('/photos');
  const bytes = readFileSync(PHOTO);
  const caption = `Face test ${Date.now()}`;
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
  const photoId = src.replace('/api/photos/', '').replace('?size=thumb', '');
  await card.getByRole('button', { name: 'Approve' }).click();
  await expect(admin.locator('li', { hasText: caption })).toHaveCount(0);

  // Approving starts reading on the server; the test then saves its own faces.
  const status = await (await admin.request.get('/api/faces/index')).json();
  expect(status.photos).toBeGreaterThan(0);
  const saved = await admin.request.post('/api/faces/index', {
    data: { photoId, faces: [face(1), face(2)] },
  });
  expect(saved.ok()).toBe(true);

  // The page shows the count and the button to read the rest.
  await admin.goto('/admin/faces');
  await expect(admin.getByRole('heading', { name: 'Face search (test)' })).toBeVisible();
  await expect(admin.getByRole('button', { name: 'Delete all face data' })).toBeEnabled();

  // A search with face 2 finds that photo; a stranger finds nothing.
  const found = await (
    await phone.request.post('/api/faces/search', { data: { descriptor: face(2) } })
  ).json();
  expect(found.photos.map((p: { id: string }) => p.id)).toContain(photoId);
  const stranger = await (
    await phone.request.post('/api/faces/search', { data: { descriptor: face(9) } })
  ).json();
  expect(stranger.photos.map((p: { id: string }) => p.id)).not.toContain(photoId);

  // The photo wall offers the search, and it asks for agreement first.
  await phone.goto('/photos');
  await phone.getByRole('link', { name: 'Find photos of me' }).click();
  await expect(phone.getByRole('heading', { name: 'Find photos of me' })).toBeVisible();
  await expect(phone.getByRole('button', { name: 'Take a selfie' })).toBeDisabled();
  await phone.getByLabel(/I agree to use my face/).check();
  await expect(phone.getByRole('button', { name: 'Take a selfie' })).toBeEnabled();

  // Deleting removes every face.
  const wiped = await admin.request.delete('/api/faces/index');
  expect((await wiped.json()).removed).toBeGreaterThan(0);
  const after = await (
    await phone.request.post('/api/faces/search', { data: { descriptor: face(2) } })
  ).json();
  expect(after.photos).toEqual([]);
  await phone.close();
  await admin.close();
});
