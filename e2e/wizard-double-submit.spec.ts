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
 * Scenario 3 of plan §13 step 10: submitting twice.
 *
 * The state machine refuses the second one — `SUBMITTED` cannot transition to
 * `SUBMITTED` — and the point of this test is what the applicant then sees. A
 * refusal that renders as nothing, or as a red toast saying "error", leaves
 * somebody clicking a button that looks broken while their application is in
 * fact already in the queue.
 */
test('a second submit shows the reason, not a dead button', async ({ page }) => {
  await stubSession(page);
  await stubReferenceData(page);
  const current = application({ status: 'DRAFT' });
  await stubMyApplication(page, () => current);

  // The patch each "Tiếp tục" sends; the row comes back unchanged.
  await page.route(`**/api/v1/vendor-applications/${APPLICATION_ID}`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: envelope(current) }),
  );

  let submitCount = 0;

  await page.route(`**/api/v1/vendor-applications/${APPLICATION_ID}/submit`, (route) => {
    submitCount += 1;

    return route.fulfill({
      status: 409,
      contentType: 'application/problem+json',
      body: problem(409, 'APPLICATION_STATE_CONFLICT', 'Hồ sơ đã được nộp và đang chờ thẩm định.'),
    });
  });

  const wizard = new WizardPage(page);
  await wizard.fillCccd('040099001156');
  await wizard.advanceTo(4);

  await wizard.submit().click();

  // The server's `detail` reaches the screen, in the applicant's language.
  await expect(page.getByText('Hồ sơ đã được nộp và đang chờ thẩm định.')).toBeVisible();
  expect(submitCount).toBe(1);

  // And the button is still usable, because the applicant may have to retry a
  // genuine failure — it is the message that tells them not to.
  await expect(wizard.submit()).toBeEnabled();
});
