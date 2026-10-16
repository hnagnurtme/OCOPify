import { describe, expect, it } from 'vitest';

import { VENDOR_APPLICATION_STEPS } from '@repo/shared-types';

import {
  LEGAL_STEP_FIELDS,
  STOREFRONT_STEP_FIELDS,
} from '@/features/vendor-onboarding/schemas/wizard.schema';

/*
 * The wizard picks a step's schema from literal keys, and the admin's "yêu cầu
 * bổ sung" modal maps a flagged field back to a step through
 * `VENDOR_APPLICATION_STEPS`. Two lists, one truth — and if they part company
 * an officer can flag a field the wizard never highlights, which leaves the
 * applicant hunting across four steps for something unmarked.
 */
describe('wizard step fields agree with the shared step map', () => {
  function fieldsOf(step: number): string[] {
    const entry = VENDOR_APPLICATION_STEPS.find((candidate) => candidate.step === step);
    return [...(entry?.fields ?? [])].sort();
  }

  it('step 2 picks exactly the fields the step map assigns to it', () => {
    expect([...LEGAL_STEP_FIELDS].sort()).toEqual(fieldsOf(2));
  });

  it('step 4 picks exactly the fields the step map assigns to it', () => {
    expect([...STOREFRONT_STEP_FIELDS].sort()).toEqual(fieldsOf(4));
  });
});
