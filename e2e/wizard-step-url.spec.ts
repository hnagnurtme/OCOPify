import { expect, test } from '@playwright/test';

import { application, stubMyApplication, stubReferenceData, stubSession } from './support/api-stub';
import { WizardPage } from './support/wizard-page';

/**
 * Scenarios 1 and 2 of plan §13 step 10.
 *
 * The step lives in the URL for two reasons that both bite in the field: a
 * `NEED_INFO` email has to link at the step holding the field that was sent
 * back, and an applicant on a rural connection who reloads in the middle must
 * not land back on step 1 with their place lost.
 */
test.describe('the step in the URL', () => {
  test.beforeEach(async ({ page }) => {
    await stubSession(page);
    await stubReferenceData(page);
    await stubMyApplication(page, () => application());
  });

  test('a reload in the middle of step 3 stays on step 3', async ({ page }) => {
    const wizard = new WizardPage(page);

    await wizard.goto(3);
    await wizard.expectStep(3, 'Chứng nhận OCOP');

    await wizard.reload();

    await wizard.expectStep(3, 'Chứng nhận OCOP');
    await expect(wizard.heading()).toHaveText('Chứng nhận OCOP');
  });

  test('a deep link opens that step, and survives a reload', async ({ page }) => {
    const wizard = new WizardPage(page);

    // The shape a NEED_INFO email links to.
    await wizard.goto(4);
    await wizard.expectStep(4, 'Thiết lập gian hàng');

    await wizard.reload();
    await wizard.expectStep(4, 'Thiết lập gian hàng');
  });

  test('a step outside the wizard falls back rather than rendering nothing', async ({ page }) => {
    const wizard = new WizardPage(page);

    await wizard.goto(9);

    // Step 2 is the fallback: it is the first step an applicant fills in.
    await expect(wizard.currentTab()).toHaveText('Khai báo pháp lý');
  });
});
