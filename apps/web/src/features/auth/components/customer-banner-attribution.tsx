import { Building2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function CustomerBannerAttribution() {
  const { t } = useTranslation('auth');

  return (
    <div className="relative z-10 border-t border-white/15 pt-8">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 backdrop-blur-sm">
          <Building2 className="h-5 w-5 text-white" />
        </div>
        <div>
          <p className="text-xs font-semibold text-white">{t('banner.customer.attribution')}</p>
          <p className="text-2xs text-white/75">{t('banner.customer.attributionSub')}</p>
        </div>
      </div>
    </div>
  );
}
