import { useTranslation } from 'react-i18next';

import { VENDOR_APPLICATION_STEPS, type VendorApplicationStep } from '@repo/shared-types';

import { cn } from '@/lib/utils';

export interface WizardProgressProps {
  step: VendorApplicationStep;
  className?: string | undefined;
}

/**
 * The phone's version of the step rail (Figma 661:46540): the step's name, "Bước
 * n/4", and one bar per step. Four nodes with their labels do not fit in 390px —
 * the rail scrolled, and the last label was cut off at "Thiết lậ" (DR-0021).
 *
 * Read-only. Going back a step on a phone is the Back button in the bar at the
 * foot of the screen.
 */
export function WizardProgress({ step, className }: WizardProgressProps) {
  const { t } = useTranslation('vendorOnboarding');
  const current = VENDOR_APPLICATION_STEPS.find((entry) => entry.step === step);
  const total = VENDOR_APPLICATION_STEPS.length;

  return (
    <div className={cn('space-y-2', className)}>
      <div className="text-label flex items-center justify-between font-medium">
        <span className="text-primary">
          {current === undefined ? null : t(`wizard.steps.${current.key}`)}
        </span>
        <span className="text-muted-foreground">
          {t('wizard.stepOf', { current: step, total })}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={step}
        aria-valuetext={t('wizard.stepOf', { current: step, total })}
        className="flex gap-1.5"
      >
        {VENDOR_APPLICATION_STEPS.map((entry) => (
          <span
            key={entry.step}
            className={cn(
              'rounded-pill h-1 flex-1',
              entry.step <= step ? 'bg-primary' : 'bg-border',
            )}
          />
        ))}
      </div>
    </div>
  );
}
