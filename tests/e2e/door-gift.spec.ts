import { expect, test, type Page } from '@playwright/test';

import { writeXlsx } from '../../src/lib/xlsx/write';

/**
 * Who are you first, then the door gift spin, and the secretariat changing
 * a gift. Runs with the shared switches: it opens the spin for a while.
 */

const PIN = process.env.E2E_ADMIN_PIN ?? '246810';

// The tests change the same gift stock, so they take turns.
test.describe.configure({ mode: 'serial' });

async function signIn(page: Page): Promise<void> {
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('gift-test');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByRole('heading', { name: /^Good (morning|afternoon|evening)/, level: 1 }),
  ).toBeVisible();
}

async function giftSettings(
  page: Page,
  opts: { mode: string; secretariat: boolean; stock: [string, string, string] },
): Promise<void> {
  await page.goto('/admin/door-gifts');
  await page.getByText('Gifts, stock and when to spin').click();
  await page.locator(`input[name="mode"][value="${opts.mode}"]`).check();
  const box = page.getByLabel('The secretariat spin too');
  if (opts.secretariat) await box.check();
  else await box.uncheck();
  for (let j = 0; j < 3; j += 1)
    await page.locator(`input[name="g${j}.stock"]`).fill(opts.stock[j]!);
  await page.getByRole('button', { name: 'Save the door gifts' }).click();
  await expect(
    page.getByText(opts.mode === 'on' ? 'The spin is open now.' : 'The spin is closed right now.'),
  ).toBeVisible();
}

test('a new phone says who it is, spins for a door gift, and the desk can change it', async ({
  page,
  browser,
}) => {
  const tag = Math.random().toString(36).slice(2, 7).toUpperCase();
  const name = `Gifty Doorprize${tag}`;
  await signIn(page);

  // A person of our own, marked secretariat so the guest counts never move.
  await page.goto('/admin/attendees');
  await page.getByLabel('Participant list file').setInputFiles({
    name: 'participants.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: writeXlsx([
      {
        name: 'List',
        rows: [
          ['No', 'Staff No', 'Name', 'Role', 'Dept'],
          [950, `G${tag}`, name, 'Secretariat', 'SPTx'],
        ],
      },
    ]),
  });
  await page.getByRole('button', { name: 'Upload' }).click();
  await expect(page.getByText(/^Uploaded: 1 added/)).toBeVisible();

  // Only the pointer is left, so the spin must land on it.
  await giftSettings(page, { mode: 'on', secretariat: true, stock: ['0', '0', '30'] });

  try {
    // The phone says who it is: no spin there, only a note that one waits.
    const phone = await browser.newPage();
    await phone.goto('/welcome?next=/agenda');
    await expect(phone.getByRole('heading', { name: 'Welcome! Who are you?' })).toBeVisible();
    // There is no way to carry on without a name.
    await expect(phone.getByRole('button', { name: 'continue without a name' })).toHaveCount(0);
    await phone.getByLabel('Your staff number').fill(`g${tag}`);
    await phone.getByRole('button', { name: 'Continue' }).click();
    await expect(phone.getByText(`${name}?`)).toBeVisible();
    await phone.getByRole('button', { name: 'Yes, that is me' }).click();
    await expect(phone).toHaveURL(/:\d+\/agenda$/);
    await phone.goto('/door-gift');
    await expect(phone.getByText(/spin for your door gift at the registration desk/)).toBeVisible();

    // At the desk: checking them in opens the spin.
    await page.goto('/admin/desk');
    await page.getByLabel('Search for a name, staff number or department').fill(`G${tag}`);
    await page.getByRole('button', { name: 'Check in' }).first().click();
    const dialog = page.getByRole('dialog', { name: `Door gift for ${name}` });
    await expect(dialog).toBeVisible();
    // Before the spin: only a mystery box, never the list of gifts.
    await expect(dialog.getByText('What will be your mystery gift?')).toBeVisible();
    await expect(dialog.getByText('Massager')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Spin!' }).click();
    await expect(dialog.getByText('Your door gift is the Presentation pointer!')).toBeVisible({
      timeout: 20_000,
    });
    await dialog.getByRole('button', { name: 'Later' }).click();
    await expect(
      page.getByText(/Door gift: Presentation pointer, not handed over yet/),
    ).toBeVisible();

    // The phone now shows the gift; asking again never spins twice.
    await phone.goto('/door-gift');
    await expect(phone.getByRole('heading', { name: 'Presentation pointer' })).toBeVisible();
    await phone.close();

    // The desk sees it, changes it, and marks it collected.
    await page.goto('/admin/door-gifts');
    await page.getByLabel('Search people').fill(`doorprize${tag}`);
    const pick = page.getByLabel(`Gift for ${name}`);
    await expect(pick).toHaveValue('pointer');
    await pick.selectOption('massager');
    await expect(page.getByLabel(`Gift for ${name}`)).toHaveValue('massager');
    await page.getByRole('button', { name: `Mark collected: Massager for ${name}` }).click();
    await expect(
      page.getByRole('button', { name: `Collected: Massager for ${name}` }),
    ).toBeVisible();
    // Taking it back lets them spin again.
    await page.getByLabel(`Gift for ${name}`).selectOption('');
    await expect(page.getByLabel(`Gift for ${name}`)).toHaveValue('');
  } finally {
    await giftSettings(page, { mode: 'first-day', secretariat: true, stock: ['30', '30', '30'] });
  }
});

test('the welcome page says when a staff number is not on the list, with no way round it', async ({
  page,
}) => {
  await page.goto('/welcome?staff=ZZ000000&next=https://evil.example');
  await expect(page.getByText(/That staff number is not on the list/)).toBeVisible();
  await expect(page.getByText(/they will add you/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'continue without a name' })).toHaveCount(0);
});

test('the desk adds someone who is not on the list, then checks them in and spins', async ({
  page,
}) => {
  await signIn(page);
  await giftSettings(page, { mode: 'on', secretariat: true, stock: ['0', '30', '0'] });
  const name = `Walk In ${Math.random().toString(36).slice(2, 7)}`;
  try {
    await page.goto('/admin/desk');
    await page.getByText('Not on the list? Add them').click();
    await page.getByLabel('Full name').fill(name);
    await page.getByRole('button', { name: 'Add to the list' }).click();
    await expect(page.getByRole('status')).toContainText(`${name} is on the list`);

    await page.getByLabel('Search for a name, staff number or department').fill(name);
    await page.getByRole('button', { name: 'Check in' }).first().click();
    const dialog = page.getByRole('dialog', { name: `Door gift for ${name}` });
    await dialog.getByRole('button', { name: 'Spin!' }).click();
    await expect(dialog.getByText('Your door gift is the Neck fan!')).toBeVisible({
      timeout: 20_000,
    });
    await dialog.getByRole('button', { name: 'Handed over' }).click();
  } finally {
    await giftSettings(page, { mode: 'first-day', secretariat: true, stock: ['30', '30', '30'] });
  }
});

test('a gift gets an uploaded photo and a short description', async ({ page }) => {
  await signIn(page);
  await page.goto('/admin/door-gifts');
  await page.getByRole('link', { name: 'Edit stock, gifts and when to spin' }).click();
  // A small red square, made here, stands in for a photo from the phone.
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGM8ISfHQApgIkn1qIZRDUNKAwBPHwEkcYw1mAAAAABJRU5ErkJggg==',
    'base64',
  );
  await page.getByLabel('Photo of Massager').setInputFiles({
    name: 'gift.png',
    mimeType: 'image/png',
    buffer: png,
  });
  await expect(page.getByText('New photo ready. Press Save to keep it.')).toBeVisible();
  await page.locator('input[name="g0.description"]').fill('Rechargeable, four heads');
  await page.getByRole('button', { name: 'Save the door gifts' }).click();

  const tile = page.getByRole('region', { name: 'Stock' });
  await expect(tile.getByText('Rechargeable, four heads')).toBeVisible();
  const src = await tile.locator('img').first().getAttribute('src');
  expect(src).toMatch(/^\/api\/door-gift\/image\/massager\?v=\d+$/);
  const image = await page.request.get(src!);
  expect(image.status()).toBe(200);
  expect(image.headers()['content-type']).toBe('image/jpeg');
});

test('three kiosks check three people in and spin at the same moment', async ({
  page,
  browser,
}) => {
  const tag = Math.random().toString(36).slice(2, 7).toUpperCase();
  const names = ['Alpha', 'Bravo', 'Charlie'].map((n) => `Trio ${n}${tag}`);
  await signIn(page);

  // Three people of our own, marked secretariat so the guest counts never move.
  await page.goto('/admin/attendees');
  await page.getByLabel('Participant list file').setInputFiles({
    name: 'participants.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: writeXlsx([
      {
        name: 'List',
        rows: [
          ['No', 'Staff No', 'Name', 'Role', 'Dept'],
          ...names.map((n, i) => [960 + i, `T${tag}${i}`, n, 'Secretariat', 'SPTx']),
        ],
      },
    ]),
  });
  await page.getByRole('button', { name: 'Upload' }).click();
  await expect(page.getByText(/^Uploaded: 3 added/)).toBeVisible();
  await giftSettings(page, { mode: 'on', secretariat: true, stock: ['30', '30', '30'] });

  // Three kiosks, each signed in on its own.
  const kiosks = await Promise.all(
    [1, 2, 3].map(async (n) => {
      const context = await browser.newContext();
      const kiosk = await context.newPage();
      await kiosk.goto('/kiosk');
      await kiosk.getByLabel('Which desk is this?').fill(`kiosk-trio-${n}`);
      await kiosk.getByLabel('Admin PIN').fill(PIN);
      await kiosk.getByRole('button', { name: 'Sign in' }).click();
      await expect(kiosk.getByRole('heading', { name: 'Check yourself in' })).toBeVisible();
      return kiosk;
    }),
  );

  try {
    // Each kiosk finds its own person, as the name search there does.
    const ids = await Promise.all(
      kiosks.map(async (kiosk, i) => {
        const found = await kiosk.request.get(
          `/api/attendees/search?kiosk=1&q=${encodeURIComponent(names[i]!)}`,
        );
        const body = (await found.json()) as { results: { id: string }[] };
        expect(body.results).toHaveLength(1);
        return body.results[0]!.id;
      }),
    );

    // All three scans at once: every one goes through.
    const scans = await Promise.all(
      kiosks.map((kiosk, i) =>
        kiosk.request.post('/api/check-in', {
          data: { attendeeId: ids[i], dayId: 'day-1', method: 'manual' },
        }),
      ),
    );
    for (const scan of scans) {
      expect(scan.status()).toBe(200);
      expect(((await scan.json()) as { outcome: string }).outcome).toBe('checked-in');
    }

    // All three spins at once: each person gets one gift.
    const spin = () =>
      Promise.all(
        kiosks.map((kiosk, i) =>
          kiosk.request.post('/api/door-gift', { data: { attendeeId: ids[i] } }),
        ),
      );
    const first = await spin();
    const gifts: string[] = [];
    for (const r of first) {
      expect(r.status()).toBe(200);
      gifts.push(((await r.json()) as { item: { id: string } }).item.id);
    }
    // Spinning again at once never gives anyone a second gift.
    const again = await spin();
    for (const [i, r] of again.entries()) {
      expect(r.status()).toBe(200);
      expect(((await r.json()) as { item: { id: string } }).item.id).toBe(gifts[i]);
    }

    // The secretariat sees each person once, with their own gift.
    await page.goto('/admin/door-gifts');
    for (const [i, n] of names.entries()) {
      await page.getByLabel('Search people').fill(n);
      await expect(page.getByLabel(`Gift for ${n}`)).toHaveValue(gifts[i]!);
    }
  } finally {
    await Promise.all(kiosks.map((k) => k.context().close()));
    await giftSettings(page, { mode: 'first-day', secretariat: true, stock: ['30', '30', '30'] });
  }
});
