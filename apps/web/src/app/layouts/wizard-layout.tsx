import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router-dom';

import type { WizardOutletContext } from '@/features/vendor-onboarding';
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
  // State, not a ref: the page has to re-render once the slot exists, or its
  // portal never finds a target.
  const [appBarSlot, setAppBarSlot] = useState<HTMLElement | null>(null);
  const context: WizardOutletContext = { appBarSlot };

  return (
    <div className="bg-background flex min-h-dvh flex-col">
      {/*
        Phones get an app bar (Figma 661:46540, 661:46327): the centred brand
        and strap line below take a third of a 844px screen before the first
        field. The slot on the right is where the page puts "Lưu nháp".
      */}
      <header className="border-border bg-card flex h-14 shrink-0 items-center gap-3 border-b px-4 sm:hidden">
        {/* The title keeps its width and the logo's strap line gives way: the
            title says where the person is, the strap line is decoration. */}
        <p className="text-heading text-foreground shrink-0">{t('wizard.appBarTitle')}</p>
        <div ref={setAppBarSlot} className="ml-auto flex shrink-0 items-center" />
        <OcopifyLogo size="sm" className="min-w-0" />
      </header>

      {/*
        Centred brand over the page, not an app bar pinned left (Figma
        222:8983). An app bar reads as a product somebody is already inside;
        this frame is the front door of an application, and the strap line is
        what names the thing being applied for.
      */}
      <header className="hidden shrink-0 flex-col items-center gap-3 px-4 pb-6 pt-10 sm:flex">
        <OcopifyLogo size="lg" layout="stacked" />
        {/* The rule between the mark and the strap line is Figma's (222:8983). */}
        {/* Same width and padding as `main`, so the rule ends where the card does. */}
        <div className="max-w-wizard w-full sm:px-8">
          <p className="text-body text-muted-foreground border-border border-t pt-3 text-center">
            {t('wizard.tagline')}
          </p>
        </div>
      </header>

      {/* `max-w-wizard` is the 768px the Figma onboarding frames are drawn at,
          named so no step page repeats the number. */}
      <main className="max-w-wizard mx-auto w-full flex-1 px-4 pt-4 sm:px-8 sm:pb-12 sm:pt-0">
        <Outlet context={context} />
      </main>

      {/* The phone frames end at the action bar; a footer under a sticky bar
          is a page that keeps scrolling after the form is done. */}
      <div className="hidden sm:block">
        <StorefrontFooter />
      </div>
    </div>
  );
}
