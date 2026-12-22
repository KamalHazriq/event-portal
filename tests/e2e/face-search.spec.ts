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
  expect(
    (await request.post('/api/faces/search', { data: { descriptor: face(1) } })).status(),
  ).toBe(404);
  expect((await request.post('/api/faces/read')).status()).toBe(404);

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
  await expect(admin.getByRole('heading', { name: 'Face search' })).toBeVisible();
  await expect(admin.getByRole('button', { name: 'Delete all face data' })).toBeEnabled();

  expect(
    (await admin.request.post('/api/faces/search', { data: { descriptor: [1, 2] } })).status(),
  ).toBe(400);

  // A search with face 2 finds that photo; a stranger finds nothing.
  const found = await (
    await admin.request.post('/api/faces/search', { data: { descriptor: face(2) } })
  ).json();
  expect(found.photos.map((p: { id: string }) => p.id)).toContain(photoId);
  const stranger = await (
    await admin.request.post('/api/faces/search', { data: { descriptor: face(9) } })
  ).json();
  expect(stranger.photos.map((p: { id: string }) => p.id)).not.toContain(photoId);

  // Participants see no sign of it, even with the address.
  await phone.goto('/photos');
  await expect(phone.getByRole('heading', { name: 'Photo wall' })).toBeVisible();
  await expect(phone.getByRole('link', { name: 'Find photos of me' })).toHaveCount(0);
  await phone.goto('/photos/find');
  await expect(phone.getByRole('heading', { name: 'We cannot find that page' })).toBeVisible();
  await expect(phone.getByRole('button', { name: 'Take a selfie' })).toHaveCount(0);

  // The secretariat's photo wall offers the search, and it asks for agreement first.
  await admin.goto('/photos');
  await admin.getByRole('link', { name: 'Find photos of me' }).click();
  await expect(admin.getByRole('heading', { name: 'Find photos of me' })).toBeVisible();
  await expect(admin.getByText('Your selfie is not saved.')).toBeVisible();
  await expect(admin.getByRole('button', { name: 'Take a selfie' })).toBeDisabled();
  await admin.getByLabel(/I agree to use my face/).check();
  await expect(admin.getByRole('button', { name: 'Take a selfie' })).toBeEnabled();

  // Deleting removes every face.
  const wiped = await admin.request.delete('/api/faces/index');
  expect((await wiped.json()).removed).toBeGreaterThan(0);
  const after = await (
    await admin.request.post('/api/faces/search', { data: { descriptor: face(2) } })
  ).json();
  expect(after.photos).toEqual([]);
  await phone.close();
  await admin.close();
});

test('a long "Might be you" list starts short, and a picked photo joins Save all', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one run is enough');
  await signIn(page);

  // The search answer and the photos are made up: 2 sure and 30 maybes.
  const bytes = readFileSync(PHOTO);
  const photos = Array.from({ length: 32 }, (_, i) => ({
    id: `made-up-${i}`,
    caption: `Made up ${i}`,
    by: '',
    sure: i < 2,
  }));
  await page.route('**/api/photos/made-up-*', (route) =>
    route.fulfill({ contentType: 'image/jpeg', body: bytes }),
  );
  await page.route('**/api/faces/search', (route) =>
    route.fulfill({ json: { ok: true, photos, read: 40, total: 40 } }),
  );
  await page.goto('/photos/find');
  await page.getByLabel(/I agree to use my face/).check();
  await page.locator('input[type=file]').last().setInputFiles(PHOTO);

  await expect(page.getByRole('heading', { name: 'Might be you (30)' })).toBeVisible();
  await expect(page.getByText(/Try a brighter selfie/)).toBeVisible();
  const picks = page.getByRole('button', { name: 'This is me' });
  await expect(picks).toHaveCount(12);

  // Picking moves the photo up, and the next one takes the focus.
  await picks.first().click();
  await expect(page.getByRole('button', { name: 'Save all 3 photos' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Might be you (29)' })).toBeVisible();
  await expect(picks.first()).toBeFocused();
  await page.getByRole('button', { name: 'Show 17 more' }).click();
  await expect(picks).toHaveCount(29);

  // Save all now has the picked photo too.
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save all 3 photos' }).click();
  const zip = readFileSync((await (await download).path()) ?? '');
  expect(zip.length).toBeGreaterThan(bytes.length * 3);
  await expect(page.getByText('Done. The zip file is in your Downloads.')).toBeVisible();

  // A wrong pick can be undone.
  await page.getByRole('button', { name: 'Not me' }).click();
  await expect(page.getByRole('button', { name: 'Save all 2 photos' })).toBeVisible();
});

test('an iPhone saves up to 30 photos with one tap, and fewer at once if that is too many', async ({
  browser,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one run is enough');
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  });
  // A stand-in for the share sheet: it needs a fresh tap, and can refuse.
  await context.addInitScript(() => {
    const w = window as unknown as { shared: number[]; most: number; close: boolean };
    w.shared = [];
    w.most = 100;
    w.close = false;
    Object.defineProperty(navigator, 'canShare', { value: () => true });
    Object.defineProperty(navigator, 'share', {
      value: async ({ files }: { files: File[] }) => {
        if (!navigator.userActivation.isActive) throw new DOMException('no tap', 'NotAllowedError');
        if (w.close) throw new DOMException('closed', 'AbortError');
        if (files.length > w.most) throw new DOMException('too much', 'DataError');
        w.shared.push(files.length);
      },
    });
  });
  const page = await context.newPage();
  await signIn(page);
  const bytes = readFileSync(PHOTO);
  let count = 12;
  const asked: string[] = [];
  await page.route('**/api/photos/made-up-*', (route) => {
    if (!route.request().url().includes('size=thumb')) asked.push(route.request().url());
    return route.fulfill({ contentType: 'image/jpeg', body: bytes });
  });
  await page.route('**/api/faces/search', (route) =>
    route.fulfill({
      json: {
        ok: true,
        read: 99,
        total: 99,
        photos: Array.from({ length: count }, (_, i) => ({
          id: `made-up-${count}-${i}`,
          caption: '',
          by: '',
          sure: true,
        })),
      },
    }),
  );
  const shared = () => page.evaluate(() => (window as unknown as { shared: number[] }).shared);
  const set = (change: { most?: number; close?: boolean }) =>
    page.evaluate((c) => void Object.assign(window, { shared: [] }, c), change);
  const search = async (n: number) => {
    count = n;
    asked.length = 0;
    await page.locator('input[type=file]').last().setInputFiles(PHOTO);
    await expect(page.getByRole('button', { name: `Save all ${n} photos` })).toBeVisible();
    // The first photos come by themselves, before any tap, each one once.
    await expect.poll(() => asked.length).toBe(Math.min(n, 30));
    await page.waitForTimeout(500);
  };
  await page.goto('/photos/find');
  await page.getByLabel(/I agree to use my face/).check();

  // One tap for all 12.
  await search(12);
  await page.getByRole('button', { name: 'Save all 12 photos' }).click();
  await expect(page.getByText('Done. Your photos are in the Photos app.')).toBeVisible();
  expect(await shared()).toEqual([12]);
  expect(asked.length).toBe(12);

  // More than 30: a second tap for the rest.
  await set({});
  await search(35);
  await page.getByRole('button', { name: 'Save all 35 photos' }).click();
  await page.getByRole('button', { name: 'Save photos 31 to 35 of 35' }).click();
  await expect(page.getByText('Done. Your photos are in the Photos app.')).toBeVisible();
  expect(await shared()).toEqual([30, 5]);

  // Closing the sheet keeps the photos ready.
  await set({ close: true });
  await search(14);
  await page.getByRole('button', { name: 'Save all 14 photos' }).click();
  await expect(page.getByRole('button', { name: 'Save the 14 photos now' })).toBeVisible();
  // A phone that refuses 14 at once gets 10, then 4.
  await set({ close: false, most: 10 });
  await page.getByRole('button', { name: 'Save the 14 photos now' }).click();
  await page.getByRole('button', { name: 'Save photos 1 to 10 of 14' }).click();
  await page.getByRole('button', { name: 'Save photos 11 to 14 of 14' }).click();
  await expect(page.getByText('Done. Your photos are in the Photos app.')).toBeVisible();
  expect(await shared()).toEqual([10, 4]);
  await context.close();
});
