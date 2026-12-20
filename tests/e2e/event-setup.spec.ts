import { expect, test } from '@playwright/test';

import { readXlsx } from '../../src/lib/xlsx/read';
import { writeXlsx } from '../../src/lib/xlsx/write';

/**
 * Set up an event: download the template, upload it, check the preview,
 * confirm, then undo. It swaps the whole agenda for a moment, so it runs on
 * its own, after every other test (see playwright.config.ts).
 */

const PIN = process.env.E2E_ADMIN_PIN ?? '246810';

test('a new event goes in from the Excel file, and undo brings the old one back', async ({
  page,
}) => {
  await page.goto('/admin/sign-in');
  await page.getByLabel('Which desk is this?').fill('desk-setup');
  await page.getByLabel('Admin PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByRole('heading', { name: /^Good (morning|afternoon|evening)/, level: 1 }),
  ).toBeVisible();

  await page.goto('/admin/setup');
  await expect(page.getByRole('heading', { name: 'Set up an event', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy the prompt' })).toBeVisible();

  // The filled template holds this event's agenda.
  const filled = await page.request.get('/api/setup/template');
  expect(filled.status()).toBe(200);
  const sheets = readXlsx(Buffer.from(await filled.body()));
  expect(sheets.map((s) => s.name)).toEqual([
    'How to fill in',
    'Event',
    'Agenda',
    'Speakers',
    'Participants',
    'Resources',
  ]);
  expect(sheets.find((s) => s.name === 'Agenda')!.rows.length).toBeGreaterThan(1);

  // A file with a mistake shows where it is, and cannot be confirmed.
  const broken = writeXlsx([
    {
      name: 'Agenda',
      rows: [
        ['Date', 'Start', 'End', 'Title'],
        ['14/03/2027', '10:00', '09:00', 'Backwards'],
      ],
    },
  ]);
  await page
    .getByLabel('Setup Excel file')
    .setInputFiles({ name: 'broken.xlsx', mimeType: 'application/octet-stream', buffer: broken });
  await page.getByRole('button', { name: 'Upload and preview' }).click();
  await expect(page.getByText('"Backwards" ends (09:00) before it starts (10:00)')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm: use this event' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Drop this file' }).click();
  await expect(page.getByText('The uploaded file was dropped. Nothing changed.')).toBeVisible();

  // A new event, without participants so the list stays as it is.
  const town = writeXlsx([
    {
      name: 'Event',
      rows: [
        ['Field', 'Value'],
        ['Event name', 'Setup Test Town Hall'],
        ['Venue', 'Hall A'],
      ],
    },
    {
      name: 'Agenda',
      rows: [
        ['Date', 'Start', 'End', 'Title', 'Type', 'Speakers'],
        ['14/03/2027', '9:00 AM', '9:45 AM', 'Setup test keynote', 'Keynote', 'Jane Setup'],
        ['14/03/2027', '10:00', '10:30', 'Setup test tea', '', ''],
      ],
    },
    {
      name: 'Speakers',
      rows: [
        ['Name', 'Job title'],
        ['Jane Setup', 'Chief Tester'],
      ],
    },
  ]);
  await page
    .getByLabel('Setup Excel file')
    .setInputFiles({ name: 'town-hall.xlsx', mimeType: 'application/octet-stream', buffer: town });
  await page.getByRole('button', { name: 'Upload and preview' }).click();
  await expect(page.getByText('File read. Check the preview below, then confirm.')).toBeVisible();
  await expect(page.getByText('Setup Test Town Hall', { exact: true })).toBeVisible();
  await expect(page.getByText(/1 days, 2 sessions, 1 speakers, 0 participants/)).toBeVisible();

  await page.getByLabel(/I have downloaded the report and photos/).check();
  await page.getByRole('button', { name: 'Confirm: use this event' }).click();
  await expect(page.getByText(/Done\. The new event is in/)).toBeVisible();

  await page.goto('/admin/agenda');
  await expect(page.getByText('Setup test keynote').first()).toBeVisible();

  await page.goto('/admin/setup');
  await page.getByRole('button', { name: 'Undo the setup' }).click();
  await expect(page.getByText('Back to the event file’s own agenda.')).toBeVisible();
  await page.goto('/admin/agenda');
  await expect(page.getByText('Setup test keynote')).toHaveCount(0);
});
