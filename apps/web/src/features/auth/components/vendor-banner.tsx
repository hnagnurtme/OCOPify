import { ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { VendorPillars } from './vendor-pillars';

export function VendorBanner() {
  const { t } = useTranslation('auth');

  return (
    <div className="from-primary via-primary to-primary-active text-primary-foreground relative flex h-full flex-col justify-between overflow-hidden bg-gradient-to-br p-8 lg:p-10">
      <div className="relative z-10 space-y-6">
        <div className="bg-primary-foreground/20 inline-block rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide backdrop-blur-md">
          {t('banner.vendor.badge')}
        </div>
        <div className="space-y-3">
          <h2 className="text-primary-foreground text-2xl font-bold leading-tight lg:text-3xl">
            {t('banner.vendor.title')}
          </h2>
          <p className="text-primary-foreground/80 text-sm leading-relaxed">
            {t('banner.vendor.subtitle')}
          </p>
        </div>
        <VendorPillars />
      </div>

      <div className="border-primary-foreground/15 text-primary-foreground/80 relative z-10 flex items-center justify-between border-t pt-8 text-xs">
        <div className="flex items-center gap-2">
          <ShieldCheck className="text-primary-foreground h-4 w-4" />
          <span>{t('banner.vendor.footer.standard')}</span>
        </div>
        <span className="text-2xs text-primary-foreground/70 font-mono">
          {t('banner.vendor.footer.version')}
        </span>
      </div>
    </div>
  );
}
