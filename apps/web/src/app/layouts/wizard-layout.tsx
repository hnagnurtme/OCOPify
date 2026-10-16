import { Outlet } from 'react-router-dom';

import { OcopifyLogo, StorefrontFooter } from '@/shared/ui';

/**
 * The frame for the onboarding wizard: brand, the step page, and the legal
 * footer. No sidebar and no account menu.
 *
 * The wizard is deliberately not inside `AppLayout`. An applicant has no gian
 * hàng yet, so every nav row the shell could offer is one they may not open —
 * and a menu full of refusals reads as a broken account rather than as an
 * application in progress.
 */
export function WizardLayout() {
  return (
    <div className="bg-background flex min-h-dvh flex-col">
      <header className="border-border bg-card h-appbar flex shrink-0 items-center px-4 sm:px-8">
        <OcopifyLogo className="h-7" />
      </header>

      {/* `max-w-wizard` is the 768px the Figma onboarding frames are drawn at,
          named so no step page repeats the number. */}
      <main className="max-w-wizard mx-auto w-full flex-1 px-4 py-8 sm:px-8 sm:py-12">
        <Outlet />
      </main>

      <StorefrontFooter />
    </div>
  );
}
