import type { ReactNode } from 'react';

import { Stack } from '@/shared/ui';

export interface StepSectionProps {
  /** Its place in the step, shown as "1." before the heading (Figma 222:9345). */
  index: number;
  heading: string;
  children: ReactNode;
}

/**
 * One numbered group of fields inside a wizard step. Steps 2 and 4 are long; the
 * number tells the applicant how many groups there are and which one they are
 * in, which a bare heading did not.
 */
export function StepSection({ index, heading, children }: StepSectionProps) {
  return (
    <section>
      <h2 className="text-body text-foreground border-border mb-4 border-b pb-2 font-semibold">
        {index}. {heading}
      </h2>
      <Stack gap="normal">{children}</Stack>
    </section>
  );
}
