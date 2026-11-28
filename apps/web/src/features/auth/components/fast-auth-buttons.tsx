import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import { buildGoogleOAuthStartUrl } from '@/features/auth/utils/post-auth-redirect';
import { GoogleIcon } from '@/shared/icons';
import { Button, DividerLabel } from '@/shared/ui';

export interface FastAuthButtonsProps {
  labelKey?: 'form.googleAuth' | 'register.googleAuth';
  redirectTo?: string | null;
}

export function FastAuthButtons({
  labelKey = 'form.googleAuth',
  redirectTo,
}: FastAuthButtonsProps) {
  const { t } = useTranslation('auth');
  const [params] = useSearchParams();
  const [isRedirecting, setIsRedirecting] = useState(false);

  const handleGoogleAuth = (): void => {
    if (isRedirecting) return;
    setIsRedirecting(true);
    const targetNext = redirectTo ?? params.get('next');
    window.location.assign(buildGoogleOAuthStartUrl(targetNext));
  };

  return (
    <div className="space-y-6">
      <DividerLabel label={t('form.orDivider')} />

      {/* Nút Đăng nhập Google */}
      <Button
        type="button"
        variant="outline"
        size="lg"
        isFullWidth
        isLoading={isRedirecting}
        onClick={handleGoogleAuth}
        className="hover:bg-primary-subtle gap-3 font-medium"
      >
        <GoogleIcon className="size-4" />
        <span>{isRedirecting ? t('form.googleRedirecting') : t(labelKey)}</span>
      </Button>
    </div>
  );
}
