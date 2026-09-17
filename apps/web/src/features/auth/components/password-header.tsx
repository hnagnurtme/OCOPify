import { useTranslation } from 'react-i18next';

interface PasswordHeaderProps {
  isCustomer: boolean;
}

export function PasswordHeader({ isCustomer }: PasswordHeaderProps) {
  const { t } = useTranslation('auth');

  return (
    <div className="flex items-center justify-between">
      <label htmlFor="auth-password" className="text-foreground text-xs font-semibold">
        {isCustomer ? t('form.customer.passwordLabel') : t('form.vendor.passwordLabel')}
      </label>
      <button
        type="button"
        className="text-primary cursor-pointer text-xs font-medium hover:underline"
      >
        {isCustomer ? t('form.customer.forgotPassword') : t('form.vendor.forgotPassword')}
      </button>
    </div>
  );
}
