import { expect, type Locator, type Page } from '@playwright/test';

/**
 * The onboarding wizard, as a page object.
 *
 * All five scenarios talk in terms of steps, so the step-chain selectors live
 * here rather than being repeated per spec. The chain is a `role="tablist"`
 * when it is interactive, which it is in the wizard, so the current step is the
 * selected tab.
 */
export class WizardPage {
  constructor(private readonly page: Page) {}

  async goto(step?: number): Promise<void> {
    const query = step === undefined ? '' : `?step=${String(step)}`;
    await this.page.goto(`/vendor/apply${query}`);
  }

  /** The heading of whichever step is open. */
  heading(): Locator {
    return this.page.getByRole('heading', { level: 1 });
  }

  currentTab(): Locator {
    return this.page.getByRole('tab', { selected: true });
  }

  /** The URL carries the step, and the chain shows the same one. */
  async expectStep(step: number, label: string): Promise<void> {
    await expect(this.page).toHaveURL(new RegExp(`[?&]step=${String(step)}(\\b|$)`));
    // The accessible name, not the text: the number in the node is
    // `aria-hidden` decoration, and the label is what the tab is called.
    await expect(this.currentTab()).toHaveAccessibleName(label);
  }

  async reload(): Promise<void> {
    await this.page.reload();
  }

  /**
   * Re-types the representative's ID number.
   *
   * The wizard never pre-fills it: the API returns it masked, and writing
   * `040099****56` back into an editable field would save the mask over the
   * real number. Every submit therefore starts by entering it again, and a
   * scenario that submits has to do the same.
   */
  async fillCccd(value: string): Promise<void> {
    await this.goto(2);
    await this.page.getByLabel('Số CCCD / CMND').fill(value);
  }

  /**
   * Walks from step 2 to a later step through the UI.
   *
   * Not `goto(4)`: that is a full page load, which throws away the id number
   * just typed — the wizard holds the form in component state and the server
   * never returns that number unmasked.
   */
  async advanceTo(step: 3 | 4): Promise<void> {
    await this.next().click();
    if (step === 4) await this.next().click();
  }

  next(): Locator {
    return this.page.getByRole('button', { name: 'Tiếp tục' });
  }

  submit(): Locator {
    return this.page.getByRole('button', { name: 'Nộp hồ sơ' });
  }
}
