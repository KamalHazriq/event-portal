import { expect, test, type Page } from '@playwright/test';

/**
 * The agenda and event details can be edited from the secretariat pages.
 * These change what every page shows, so this runs in the shared-switches
 * project, after everything else, and resets what it changed.
 */

// Two of these tests reset all edited content, so they must not overlap.
test.describe.configure({ mode: 'serial' });

const PIN = process.env.E2E_ADMIN_PIN ?? '246810';

async function signIn(page: Page): Promise<void> {
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('desk-content');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByRole('heading', { name: /^Good (morning|afternoon|evening)/, level: 1 }),
  ).toBeVisible();
}

async function reset(page: Page): Promise<void> {
  await page.goto('/admin/event-info');
  await page.getByLabel('Yes, throw away all my changes').check();
  await page.getByRole('button', { name: 'Reset everything' }).click();
  await expect(page.getByText(/Reset\. Everything is back to the event file/)).toBeVisible();
}

test('edit a session, add one, and get a plain reason when it does not fit', async ({
  page,
  request,
}) => {
  await signIn(page);
  await reset(page);
  try {
    await page.goto('/admin/agenda');
    const session = page.locator('details', { hasText: 'Welcome and opening remarks' }).first();
    await session.locator(':scope > summary').click();
    await session.getByLabel('Title', { exact: true }).fill('Opening, edited by the secretariat');
    await session.getByLabel('Room').fill('Room 42');
    await session.getByRole('button', { name: 'Save this session' }).click();
    await expect(page.getByText('Saved. It is live now.')).toBeVisible();
    await expect(page.getByText('Opening, edited by the secretariat').first()).toBeVisible();

    // Attendees see it straight away.
    const agenda = await request.get('/agenda?day=day-1');
    expect(await agenda.text()).toContain('Opening, edited by the secretariat');

    // A report link with its own button words.
    await page.goto('/admin/agenda');
    const withLink = page
      .locator('details', { hasText: 'Opening, edited by the secretariat' })
      .first();
    await withLink.locator(':scope > summary').click();
    await withLink.getByLabel(/Slides or handout link/).fill('https://example.org/report.pdf');
    await withLink.getByLabel(/Button label/).fill('Open the report');
    await withLink.getByRole('button', { name: 'Save this session' }).click();
    await expect(page.getByText('Saved. It is live now.')).toBeVisible();
    const sessionHtml = await (await request.get('/session/d1-opening')).text();
    expect(sessionHtml).toContain('Open the report');
    expect(sessionHtml).toContain('https://example.org/report.pdf');

    // Backwards times are refused, in plain words, and nothing is saved.
    await page.goto('/admin/agenda');
    const again = page
      .locator('details', { hasText: 'Opening, edited by the secretariat' })
      .first();
    await again.locator(':scope > summary').click();
    await again.getByLabel('Starts', { exact: true }).fill('12:00');
    await again.getByLabel('Ends', { exact: true }).fill('11:00');
    await again.getByRole('button', { name: 'Save this session' }).click();
    const refused = page.getByRole('alert').filter({ hasText: 'That was not saved.' });
    await expect(refused).toContainText('ends before it starts');

    // Add a session to Day 1.
    await page.goto('/admin/agenda');
    await page.getByText('+ Add a session to Day 1').click();
    const form = page.locator('#add-day-1 form');
    await form.getByLabel('Title').fill('Bus to the dinner');
    await form.getByLabel('Starts', { exact: true }).fill('18:30');
    await form.getByLabel('Ends', { exact: true }).fill('19:00');
    await form.getByLabel('Room').fill('Hotel lobby');
    await form.getByRole('button', { name: 'Add session' }).click();
    await expect(page.getByText('Saved. It is live now.')).toBeVisible();
    expect(await (await request.get('/agenda?day=day-1')).text()).toContain('Bus to the dinner');

    // An added session can be deleted again.
    const added = page.locator('details', { hasText: 'Bus to the dinner' }).first();
    // A session just added is already open.
    if (!(await added.evaluate((el) => (el as HTMLDetailsElement).open))) {
      await added.locator(':scope > summary').click();
    }
    await added.getByRole('button', { name: 'Delete this session' }).click();
    // The delete saves in the background: wait until the agenda drops it.
    await expect
      .poll(async () => (await request.get('/agenda?day=day-1')).text(), { timeout: 10_000 })
      .not.toContain('Bus to the dinner');
  } finally {
    await reset(page);
  }
  expect(await (await request.get('/agenda?day=day-1')).text()).not.toContain(
    'Opening, edited by the secretariat',
  );
});

test('edit the event details, an info line and a resource', async ({ page, request }) => {
  await signIn(page);
  await reset(page);
  try {
    await page.goto('/admin/event-info');
    await page.getByLabel('Footer credit').fill('© 2026 Test credit line');
    await page.getByLabel('Venue', { exact: true }).fill('The Test Hall');
    await page.getByRole('button', { name: 'Save the event details' }).click();
    await expect(page.getByText('Saved. It is live now.')).toBeVisible();
    const info = await (await request.get('/info')).text();
    expect(info).toContain('© 2026 Test credit line');
    expect(info).toContain('The Test Hall');

    // An info line that read "Coming soon" now has its text.
    await page.goto('/admin/event-info?tab=info');
    const parking = page.locator('fieldset', { hasText: 'Getting there' });
    await parking.getByLabel('Text', { exact: true }).last().fill('Level 3 car park, free');
    await page.getByRole('button', { name: 'Save the info page' }).click();
    await expect(page.getByText('Saved. It is live now.')).toBeVisible();
    expect(await (await request.get('/info')).text()).toContain('Level 3 car park, free');

    // A resource link is added, and a bad link is refused.
    await page.goto('/admin/event-info?tab=resources');
    const fresh = page.locator('fieldset', { hasText: 'Add a resource' }).first();
    await fresh.getByLabel('Title', { exact: true }).fill('Summit slides');
    await fresh.getByLabel(/^Link/).fill('javascript:alert(1)');
    await page.getByRole('button', { name: 'Save the resources' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'That was not saved.' })).toBeVisible();
    await page.goto('/admin/event-info?tab=resources');
    const fresh2 = page.locator('fieldset', { hasText: 'Add a resource' }).first();
    await fresh2.getByLabel('Title', { exact: true }).fill('Summit slides');
    await fresh2.getByLabel(/^Link/).fill('https://files.example.org/slides.pdf');
    await page.getByRole('button', { name: 'Save the resources' }).click();
    await expect(page.getByText('Saved. It is live now.')).toBeVisible();
    expect(await (await request.get('/resources')).text()).toContain('Summit slides');
  } finally {
    await reset(page);
  }
});

test('the editor pages are shut to anyone without the PIN', async ({ request }) => {
  for (const path of ['/admin/agenda', '/admin/event-info']) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect([302, 303, 307, 308]).toContain(response.status());
    expect(response.headers().location).toContain('/admin/sign-in');
  }
});

test('a poster PDF is uploaded onto a session, shows to attendees, and is removed', async ({
  page,
  request,
}) => {
  await signIn(page);
  await reset(page);
  try {
    await page.goto('/admin/event-info?tab=resources');
    const form = page.locator('#upload form').first();
    await form.locator('input[type=file]').setInputFiles({
      name: 'Opening poster.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%test poster\n%%EOF\n'),
    });
    await form.getByLabel('Title').fill('Opening poster');
    const target = await form
      .locator('option', { hasText: 'Welcome and opening remarks' })
      .first()
      .getAttribute('value');
    await form.getByLabel('Add it to').selectOption(target ?? '');
    await form.getByRole('button', { name: 'Upload' }).click();
    await expect(page.getByText('Uploaded and added. Attendees can open it now.')).toBeVisible();

    // Attendees find it on the Resources page, and the file opens.
    const link = page.getByRole('link', { name: 'Opening poster' });
    const href = (await link.getAttribute('href')) ?? '';
    expect(href).toMatch(/^\/files\/[A-Za-z0-9_-]+$/);
    const file = await request.get(href);
    expect(file.headers()['content-type']).toBe('application/pdf');
    expect(await (await request.get('/resources')).text()).toContain('From the sessions');

    // A slide deck is refused: slides stay as links.
    await form.locator('input[type=file]').setInputFiles({
      name: 'deck.pptx',
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      buffer: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0]),
    });
    await form.getByRole('button', { name: 'Upload' }).click();
    await expect(page.getByText('Only PDF or image files. Share slides as a link.')).toBeVisible();

    await page.getByRole('button', { name: 'Remove Opening poster' }).click();
    await expect(page.getByText('Removed, and taken off where it was used.')).toBeVisible();
    expect((await request.get(href)).status()).toBe(404);
  } finally {
    await reset(page);
  }
});

test('a speaker edit and photo show on the Speakers page', async ({ page, request }) => {
  await signIn(page);
  await reset(page);
  try {
    await page.goto('/admin/agenda#speakers');
    const card = page.locator('#p-sp-cdio');
    await card.locator(':scope > summary').click();
    await card.getByLabel('Name', { exact: true }).fill('Ir. Test Speaker');
    await card.getByLabel('Short bio').fill('Leads digital and IT for the group.');
    await card.getByRole('button', { name: 'Save this speaker' }).click();
    await expect(page.getByText('Saved. It is live now.')).toBeVisible();

    // A tiny PNG as the photo.
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    const again = page.locator('#p-sp-cdio');
    await again.getByLabel(/^Photo/).setInputFiles({
      name: 'speaker.png',
      mimeType: 'image/png',
      buffer: png,
    });
    await again.getByRole('button', { name: 'Upload the photo' }).click();
    await expect(page.getByText('Photo saved. It shows on the Speakers page now.')).toBeVisible();

    const speakers = await (await request.get('/speakers')).text();
    expect(speakers).toContain('Ir. Test Speaker');
    expect(speakers).toContain('Leads digital and IT for the group.');
    expect(speakers).toMatch(/src="\/files\/[A-Za-z0-9_-]+"/);

    await page.locator('#p-sp-cdio').getByRole('button', { name: 'Remove the photo' }).click();
    await expect(page.getByText('Photo removed.')).toBeVisible();
    expect(await (await request.get('/speakers')).text()).not.toMatch(/src="\/files\//);

    // A photo with its background removed stands out of its frame.
    const cutoutPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAACgAAAAyCAYAAAAus5mQAAAAt0lEQVR4nO2WsRGDMAxFlcxAnTlSZCIKhqHIRBTMkTo7JB2F4S7oP85HfP+VPiQ9y/ahCGPMf3M5KtH8HD7l2r0fcX6cYEushIhe1cCIfXKZ77aQBbNFVUlJUC2mxKEjrkFakNwnJb69DtbGghQLUtKCdADIxrfXwQi9i0qc3MFsMXVT6Ij3FiX39vQTtTHmB6tX1t0eaGI+gvdrWrza/NXVxIIUC1IsSLEgxYIUC1IsSLEg5fSCX3SYMEtHOozUAAAAAElFTkSuQmCC',
      'base64',
    );
    const cut = page.locator('#p-sp-cdio');
    await cut.getByLabel(/^Photo/).setInputFiles({
      name: 'cutout.png',
      mimeType: 'image/png',
      buffer: cutoutPng,
    });
    await expect(cut.getByText(/Background removed/)).toBeVisible();
    await cut.getByRole('button', { name: 'Upload the photo' }).click();
    await expect(page.getByText('Photo saved. It shows on the Speakers page now.')).toBeVisible();
    expect(await (await request.get('/speakers')).text()).toMatch(/class="portrait-cutout"/);

    // As a mystery speaker the name shows nowhere attendees can look.
    const mystery = page.locator('#p-sp-cdio');
    await mystery.getByLabel(/Mystery speaker/).check();
    await mystery.getByRole('button', { name: 'Save this speaker' }).click();
    await expect(page.getByText('Saved. It is live now.')).toBeVisible();
    for (const path of ['/speakers', '/agenda', '/session/d1-panel']) {
      const html = await (await request.get(path)).text();
      expect(html, path).toContain('Mystery speaker');
      expect(html, path).not.toContain('Ir. Test Speaker');
      expect(html, path).not.toContain('Leads digital and IT');
      expect(html, path).not.toContain('sp-cdio');
    }
    expect(await (await request.get('/speakers')).text()).not.toMatch(/src="\/files\//);
  } finally {
    await reset(page);
  }
});
