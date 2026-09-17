import { useTranslation } from 'react-i18next';

import { CustomerBannerAttribution } from './customer-banner-attribution';
import { CustomerBannerPillars } from './customer-banner-pillars';

export function CustomerBanner() {
  const { t } = useTranslation('auth');

  return (
    <div className="from-primary via-primary to-primary-active text-primary-foreground relative flex h-full flex-col justify-between overflow-hidden bg-gradient-to-br p-8 lg:p-10">
      <div className="relative z-10 space-y-6">
        <div className="bg-primary-foreground/20 inline-block rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide backdrop-blur-md">
          {t('banner.customer.badge')}
        </div>
        <div className="space-y-3">
          <h2 className="text-primary-foreground text-2xl font-bold leading-tight lg:text-3xl">
            {t('banner.customer.title')}
          </h2>
          <p className="text-primary-foreground/80 text-sm leading-relaxed">
            {t('banner.customer.subtitle')}
          </p>
        </div>

        <CustomerBannerPillars />
      </div>

      <CustomerBannerAttribution />
    </div>
  );
}
