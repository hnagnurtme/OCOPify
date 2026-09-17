import { Building2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function CustomerBannerAttribution() {
  const { t } = useTranslation('auth');

  return (
    <div className="border-primary-foreground/15 relative z-10 border-t pt-8">
      <div className="flex items-center gap-3">
        <div className="bg-primary-foreground/15 flex h-9 w-9 items-center justify-center rounded-lg backdrop-blur-sm">
          <Building2 className="text-primary-foreground h-5 w-5" />
        </div>
        <div>
          <p className="text-primary-foreground text-xs font-semibold">
            {t('banner.customer.attribution')}
          </p>
          <p className="text-2xs text-primary-foreground/75">
            {t('banner.customer.attributionSub')}
          </p>
        </div>
      </div>
    </div>
  );
}
