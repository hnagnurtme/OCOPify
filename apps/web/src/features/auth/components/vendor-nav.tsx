import { PhoneCall } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function VendorNav() {
  const { t } = useTranslation('auth');

  return (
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
  );
}
