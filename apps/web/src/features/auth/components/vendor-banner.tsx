import { ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { VendorPillars } from './vendor-pillars';

export function VendorBanner() {
  const { t } = useTranslation('auth');

  return (
    <div className="from-primary via-primary to-primary-active text-primary-foreground relative flex h-full flex-col justify-between overflow-hidden bg-gradient-to-br p-8 lg:p-10">
      <div className="relative z-10 space-y-6">
        <div className="inline-block rounded-full bg-white/20 px-3 py-1 text-xs font-semibold uppercase tracking-wide backdrop-blur-md">
          {t('banner.vendor.badge')}
        </div>
        <div className="space-y-3">
          <h2 className="text-2xl font-bold leading-tight text-white lg:text-3xl">
            {t('banner.vendor.title')}
          </h2>
          <p className="text-sm leading-relaxed text-white/80">{t('banner.vendor.subtitle')}</p>
        </div>
        <VendorPillars />
      </div>

      <div className="relative z-10 flex items-center justify-between border-t border-white/15 pt-8 text-xs text-white/80">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-white" />
          <span>{t('banner.vendor.footer.standard')}</span>
        </div>
        <span className="text-2xs font-mono text-white/70">
          {t('banner.vendor.footer.version')}
        </span>
      </div>
    </div>
  );
}
