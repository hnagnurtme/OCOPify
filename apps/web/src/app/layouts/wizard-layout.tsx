import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation('vendorOnboarding');

  return (
    <div className="bg-background flex min-h-dvh flex-col">
      {/*
        Centred brand over the page, not an app bar pinned left (Figma
        222:8983). An app bar reads as a product somebody is already inside;
        this frame is the front door of an application, and the strap line is
        what names the thing being applied for.
      */}
      <header className="flex shrink-0 flex-col items-center gap-3 px-4 pb-6 pt-10">
        <OcopifyLogo size="lg" />
        <p className="text-body text-muted-foreground text-center">{t('wizard.tagline')}</p>
      </header>

      {/* `max-w-wizard` is the 768px the Figma onboarding frames are drawn at,
          named so no step page repeats the number. */}
      <main className="max-w-wizard mx-auto w-full flex-1 px-4 pb-12 sm:px-8">
        <Outlet />
      </main>

      <StorefrontFooter />
    </div>
  );
}
