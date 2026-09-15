import React from 'react';
import { useTranslation } from 'react-i18next';

interface AuthFooterProps {
  role: 'customer' | 'vendor';
}

export function AuthFooter({ role }: AuthFooterProps): React.JSX.Element {
  const { t } = useTranslation('auth');

  if (role === 'customer') {
    return (
      <footer className="border-border bg-card text-muted-foreground w-full border-t py-6 text-xs">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
          <p>{t('footer.customer.copyright')}</p>
          <div className="flex items-center gap-6">
            <a href="#terms" className="hover:text-primary transition-colors">
              {t('footer.customer.terms')}
            </a>
            <a href="#privacy" className="hover:text-primary transition-colors">
              {t('footer.customer.privacy')}
            </a>
            <a href="#help" className="hover:text-primary transition-colors">
              {t('footer.customer.help')}
            </a>
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="border-border bg-card text-muted-foreground w-full border-t py-8 text-xs">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 sm:px-6 md:flex-row lg:px-8">
        <div className="space-y-1 text-center md:text-left">
          <p className="text-foreground font-semibold">{t('footer.vendor.title')}</p>
          <p>{t('footer.vendor.subtitle')}</p>
        </div>
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-6">
          <a href="#rules" className="hover:text-primary transition-colors">
            {t('footer.vendor.rules')}
          </a>
          <a href="#privacy" className="hover:text-primary transition-colors">
            {t('footer.vendor.privacy')}
          </a>
          <a href="#standards" className="hover:text-primary transition-colors">
            {t('footer.vendor.standards')}
          </a>
        </div>
      </div>
      <div className="border-border/50 text-muted-foreground/80 mx-auto mt-4 max-w-7xl border-t px-4 pt-4 text-center sm:px-6 lg:px-8">
        {t('footer.vendor.copyright')}
      </div>
    </footer>
  );
}
