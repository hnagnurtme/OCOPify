import { expect, test } from '@playwright/test';

import {
  APPLICATION_ID,
  application,
  envelope,
  stubMyApplication,
  stubReferenceData,
  stubSession,
} from './support/api-stub';
import { WizardPage } from './support/wizard-page';

/**
 * Scenario 4 of plan §13 step 10: the full round trip.
 *
 * NEED_INFO sends an applicant back into a form they have already submitted
 * once. What has to hold is that they land on the step holding the field that
 * was sent back, that the reviewer's words are on screen, and that resubmitting
 * moves them out of the form again — not that the server's state machine works,
 * which the API's own suite covers.
 */
test('need-info sends the applicant to the flagged step and back out again', async ({ page }) => {
  await stubSession(page);
  await stubReferenceData(page);

  let current = application({
    status: 'NEED_INFO',
    needInfoMessage: 'Ảnh ĐKKD bị mờ, vui lòng tải lại.',
    // A step-4 field on purpose: step 2 is also the wizard's default, so a
    // flagged field there would pass even if `requestedChanges` were ignored.
    requestedChanges: { fields: ['bankAccountHolder'] },
  });

  await stubMyApplication(page, () => current);

  await page.route(`**/api/v1/vendor-applications/${APPLICATION_ID}`, (route) => {
    // The patch the step sends on "Tiếp tục"; the row keeps its status.
    return route.fulfill({ status: 200, contentType: 'application/json', body: envelope(current) });
  });

  await page.route(`**/api/v1/vendor-applications/${APPLICATION_ID}/submit`, (route) => {
    current = application({ status: 'RESUBMITTED' });
    return route.fulfill({ status: 200, contentType: 'application/json', body: envelope(current) });
  });

  const wizard = new WizardPage(page);

  /*
   * No `?step=`: the destination comes from the row. `bankAccountHolder`
   * belongs to step 4, so that is where an applicant who opens the wizard from
   * the status page lands — not on the first step, hunting for an unmarked
   * field across four of them.
   */
  await wizard.goto();
  await expect(page).toHaveURL(/[?&]step=4(\b|$)/);

  // The reviewer's sentence, not a status label.
  await expect(page.getByText('Ảnh ĐKKD bị mờ, vui lòng tải lại.')).toBeVisible();

  await wizard.fillCccd('040099001156');
  await wizard.advanceTo(4);
  await wizard.submit().click();

  /*
   * RESUBMITTED is not editable, so the wizard hands over to the status page —
   * with `replace`, so Back does not return to a form that can no longer be
   * submitted.
   */
  await expect(page).toHaveURL(/\/vendor\/apply\/status$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
