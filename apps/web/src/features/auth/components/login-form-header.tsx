import { useTranslation } from 'react-i18next';

interface LoginFormHeaderProps {
  isCustomer: boolean;
}

export function LoginFormHeader({ isCustomer }: LoginFormHeaderProps) {
  const { t } = useTranslation('auth');

  return (
    <div className="space-y-1">
      <h1 className="text-foreground text-xl font-bold tracking-tight sm:text-2xl">
        {isCustomer ? t('form.customer.title') : t('form.vendor.title')}
      </h1>
      <p className="text-muted-foreground text-xs sm:text-sm">
        {isCustomer ? t('form.customer.subtitle') : t('form.vendor.subtitle')}
      </p>
    </div>
  );
}
