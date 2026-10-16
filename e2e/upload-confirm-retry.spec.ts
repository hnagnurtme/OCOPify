import { expect, test } from '@playwright/test';

import {
  APPLICATION_ID,
  application,
  envelope,
  problem,
  stubMyApplication,
  stubReferenceData,
  stubSession,
} from './support/api-stub';
import { WizardPage } from './support/wizard-page';

/**
 * Scenario 5 of plan §13 step 10: the confirm hop fails after the bytes landed.
 *
 * This is the one scenario a real backend cannot stage. Hop 2 puts the file in
 * the bucket; if hop 3 then fails, the bytes exist with no row pointing at them.
 * The retry must repeat hop 3 with the same `storageKey` — a retry that started
 * over would upload a second copy of an 8 MB licence photo and orphan the first.
 */
test('the retry repeats only the confirm hop, with the same storageKey', async ({ page }) => {
  await stubSession(page);
  await stubReferenceData(page);
  await stubMyApplication(page, () => application());

  const storageKey = `vendor-applications/${APPLICATION_ID}/BUSINESS_LICENSE/e2e.png`;
  let presignCount = 0;
  let putCount = 0;
  const confirmedKeys: string[] = [];

  await page.route(
    `**/api/v1/vendor-applications/${APPLICATION_ID}/documents/presigned-url`,
    (route) => {
      presignCount += 1;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: envelope({
          uploadUrl: 'http://localhost:9000/ocopify-media-private/e2e-upload',
          storageKey,
          expiresInSeconds: 600,
        }),
      });
    },
  );

  // Hop 2: the object store. Always succeeds here; the failure is hop 3.
  await page.route('http://localhost:9000/**', (route) => {
    putCount += 1;
    return route.fulfill({ status: 200, body: '' });
  });

  await page.route(
    `**/api/v1/vendor-applications/${APPLICATION_ID}/documents/confirm`,
    async (route) => {
      const body = route.request().postDataJSON() as { storageKey: string };
      confirmedKeys.push(body.storageKey);

      // Fails once, then succeeds — which is what makes the retry observable.
      if (confirmedKeys.length === 1) {
        return route.fulfill({
          status: 503,
          contentType: 'application/problem+json',
          body: problem(503, 'STORAGE_UNAVAILABLE', 'Không ghi nhận được tài liệu.'),
        });
      }

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: envelope({
          id: '33333333-3333-3333-3333-333333333333',
          documentType: 'BUSINESS_LICENSE',
          fileName: 'e2e.png',
          mimeType: 'image/png',
          fileSizeBytes: 12,
          storageKey: body.storageKey,
          createdAt: new Date().toISOString(),
        }),
      });
    },
  );

  const wizard = new WizardPage(page);
  await wizard.goto(2);

  await page
    .getByLabel('Ảnh Giấy phép ĐKKD')
    .or(page.locator('input[type="file"]').first())
    .setInputFiles({
      name: 'e2e.png',
      mimeType: 'image/png',
      buffer: Buffer.from('e2e-upload'),
    });

  // The failed confirm says the bytes arrived but were not recorded — the one
  // message that tells the applicant retrying is safe.
  await expect(page.getByText('Thử lại')).toBeVisible();

  await page.getByRole('button', { name: 'Thử lại' }).click();

  await expect.poll(() => confirmedKeys.length, { message: 'confirm should run twice' }).toBe(2);

  // Same key both times, and hops 1 and 2 ran exactly once.
  expect(confirmedKeys).toEqual([storageKey, storageKey]);
  expect(presignCount).toBe(1);
  expect(putCount).toBe(1);
});
