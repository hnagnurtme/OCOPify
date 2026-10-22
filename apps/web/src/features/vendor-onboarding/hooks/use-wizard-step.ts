import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

import { VENDOR_APPLICATION_STEPS, type VendorApplicationStep } from '@repo/shared-types';

const FIRST_STEP = 2;
const LAST_STEP = VENDOR_APPLICATION_STEPS.length;

/*
 * Step 1 is the account, made on /register before `RouteGuard` lets anybody in
 * here. It stays on the rail as done, but it has no panel: opening it rendered
 * an empty card (DR-0021).
 */
function parseStep(raw: string | null): VendorApplicationStep {
  const parsed = Number(raw);
  const found = VENDOR_APPLICATION_STEPS.find(
    (entry) => entry.step === parsed && entry.step >= FIRST_STEP,
  );
  return found?.step ?? FIRST_STEP;
}

/**
 * The current step, in the URL rather than in component state.
 *
 * Two things need it there. A `NEED_INFO` email has to be able to link at the
 * exact step holding the field a reviewer sent back — pointing at the first
 * step leaves the applicant hunting across four. And F5 in the middle of step 3
 * must not reopen step 1; a cooperative's officer filling this on a phone will
 * reload, and losing their place reads as losing their work.
 */
export interface WizardStepControls {
  step: VendorApplicationStep;
  /**
   * True when the URL names a step.
   *
   * The page needs the difference: a `NEED_INFO` row with no step in the URL
   * should be sent to the step holding the flagged field, while a step the
   * person asked for — from an email link or a reload — must not be overridden.
   */
  hasExplicitStep: boolean;
  isFirst: boolean;
  isLast: boolean;
  goToStep: (next: VendorApplicationStep) => void;
  goNext: () => void;
  goBack: () => void;
}

export function useWizardStep(): WizardStepControls {
  const [searchParams, setSearchParams] = useSearchParams();
  const step = parseStep(searchParams.get('step'));

  const goToStep = useCallback(
    (next: VendorApplicationStep) => {
      const params = new URLSearchParams(searchParams);
      params.set('step', String(next));
      // `replace`: walking the wizard is not browser history. Without this, Back
      // from the status page lands on step 4, then 3, then 2 before it leaves.
      setSearchParams(params, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  return {
    step,
    hasExplicitStep: searchParams.get('step') !== null,
    isFirst: step <= FIRST_STEP,
    isLast: step >= LAST_STEP,
    goToStep,
    goNext: () => {
      if (step < LAST_STEP) goToStep((step + 1) as VendorApplicationStep);
    },
    goBack: () => {
      if (step > FIRST_STEP) goToStep((step - 1) as VendorApplicationStep);
    },
  };
}
