import { expect, test } from '@playwright/test';

import { FIREBASE_HOST, STAY_COOKIE } from '../../src/lib/canonical-host';

test('/laptop on the old address keeps that browser there; elsewhere it only goes home', async ({
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one run is enough');
  const onOld = await request.get('/laptop', {
    headers: { 'x-forwarded-host': FIREBASE_HOST },
    maxRedirects: 0,
  });
  expect(onOld.status()).toBe(307);
  expect(new URL(onOld.headers().location ?? '', 'http://x').pathname).toBe('/');
  expect(onOld.headers()['set-cookie'] ?? '').toContain(`${STAY_COOKIE}=1`);

  const elsewhere = await request.get('/laptop', { maxRedirects: 0 });
  expect(elsewhere.status()).toBe(307);
  expect(elsewhere.headers()['set-cookie'] ?? '').not.toContain(STAY_COOKIE);
});
