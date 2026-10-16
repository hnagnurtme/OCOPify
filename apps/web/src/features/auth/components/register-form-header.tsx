import { useTranslation } from 'react-i18next';

export function RegisterFormHeader() {
  const { t } = useTranslation('auth');

  return (
    <div>
      <h1 className="text-foreground text-display font-bold tracking-tight">
        {t('register.title', 'Tạo tài khoản mới')}
      </h1>
      <p className="text-muted-foreground text-body mt-2">
        {t(
          'register.subtitle',
          'Đăng ký ngay để đưa sản phẩm OCOP tiếp cận hàng triệu khách hàng.',
        )}
      </p>
    </div>
  );
}
