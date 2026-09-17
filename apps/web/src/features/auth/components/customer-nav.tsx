import { HelpCircle, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function CustomerNav() {
  const { t } = useTranslation('auth');

  return (
    <>
      <div className="text-primary hidden items-center gap-1.5 sm:flex">
        <ShieldCheck className="h-4 w-4" />
        <span>{t('header.customer.verifiedBadge')}</span>
      </div>
      <div className="bg-border hidden h-4 w-px sm:block" />
      <button
        type="button"
        className="text-muted-foreground hover:text-primary flex cursor-pointer items-center gap-1 transition-colors"
      >
        <HelpCircle className="h-4 w-4" />
        <span>{t('header.customer.needHelp')}</span>
      </button>
    </>
  );
}
