import React from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, HelpCircle, PhoneCall, Sprout } from 'lucide-react';

interface AuthHeaderProps {
  role: 'customer' | 'vendor';
}

export function AuthHeader({ role }: AuthHeaderProps): React.JSX.Element {
  const { t } = useTranslation('auth');

  return (
    <header className="border-border bg-card/90 sticky top-0 z-30 w-full border-b backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand Logo */}
        <div className="flex items-center gap-3">
          <div className="bg-primary text-primary-foreground shadow-primary/20 flex h-10 w-10 items-center justify-center rounded-xl shadow-md">
            <Sprout className="h-6 w-6" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-foreground text-xl font-bold tracking-tight">OCOPify</span>
            {role === 'vendor' && (
              <span className="bg-primary-light text-primary rounded-md px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider">
                {t('header.vendor.tag')}
              </span>
            )}
          </div>
        </div>

        {/* Dynamic Navigation according to Role */}
        <div className="flex items-center gap-4 text-xs font-medium sm:text-sm">
          {role === 'customer' ? (
            <>
              <div className="text-primary hidden items-center gap-1.5 sm:flex">
                <ShieldCheck className="h-4 w-4" />
                <span>{t('header.customer.verifiedBadge')}</span>
              </div>
              <div className="bg-border hidden h-4 w-px sm:block" />
              <button
                type="button"
                className="text-muted-foreground hover:text-primary flex items-center gap-1 transition-colors"
              >
                <HelpCircle className="h-4 w-4" />
                <span>{t('header.customer.needHelp')}</span>
              </button>
            </>
          ) : (
            <div className="flex items-center gap-4 sm:gap-6">
              <button
                type="button"
                className="text-muted-foreground hover:text-foreground hidden cursor-pointer text-xs font-medium transition-colors sm:text-sm md:inline"
              >
                {t('header.vendor.guide')}
              </button>
              <button
                type="button"
                className="text-muted-foreground hover:text-foreground hidden cursor-pointer text-xs font-medium transition-colors sm:text-sm md:inline"
              >
                {t('header.vendor.support')}
              </button>
              <div className="bg-primary-light text-primary flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold">
                <PhoneCall className="h-3.5 w-3.5" />
                <span>{t('header.vendor.hotline')}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
