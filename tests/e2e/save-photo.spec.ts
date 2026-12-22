import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test } from '@playwright/test';

/**
 * Saving one photo from the wall. Windows also has a share window, but it
 * cannot save, so only an iPhone or iPad may open it.
 */
const PHOTO = join(process.cwd(), 'scripts', 'demo-photos', 'demo-3.jpg');
const DEVICES = {
  Windows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  Android:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  iPhone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
};

for (const [device, userAgent] of Object.entries(DEVICES)) {
  test(`${device}: saving a photo works from the wall and from the open photo`, async ({
    browser,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'one run is enough');
    const context = await browser.newContext({ userAgent, viewport: { width: 1000, height: 900 } });
    await context.addInitScript(() => {
      const w = window as unknown as { shared: string[] };
      w.shared = [];
      Object.defineProperty(navigator, 'canShare', { value: () => true });
      Object.defineProperty(navigator, 'share', {
        value: async ({ files }: { files: File[] }) => void w.shared.push(files[0]!.name),
      });
    });
    const page = await context.newPage();
    const bytes = readFileSync(PHOTO);
    await page.route(/\/api\/photos\/[^/?]+$/, (route) =>
      route.fulfill({ contentType: 'image/jpeg', body: bytes }),
    );
    const downloads: string[] = [];
    page.on('download', (d) => downloads.push(d.suggestedFilename()));
    const saved = () =>
      device === 'iPhone'
        ? page.evaluate(() => (window as unknown as { shared: string[] }).shared)
        : Promise.resolve(downloads);

    await page.goto('/photos');
    await page
      .getByRole('link', { name: /^Save the photo/ })
      .first()
      .click();
    await expect.poll(async () => (await saved()).length).toBe(1);

    await page.locator('a[data-photo-open]').first().click();
    await page.getByRole('button', { name: 'Save photo' }).click();
    await expect.poll(async () => (await saved()).length).toBe(2);
    for (const name of await saved()) expect(name).toMatch(/^power-summit-.+\.jpg$/);
    // Never both ways at once.
    if (device === 'iPhone') expect(downloads).toEqual([]);
    else
      expect(await page.evaluate(() => (window as unknown as { shared: string[] }).shared)).toEqual(
        [],
      );
    await context.close();
  });
}
