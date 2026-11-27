import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import { AuthHeader } from '@/features/auth/components/auth-header';
import { ForgotPasswordModal } from '@/features/auth/components/forgot-password-modal';
import { LoginForm } from '@/features/auth/components/login-form';
import { LoginHeroBanner } from '@/features/auth/components/login-hero-banner';
import { useToast } from '@/shared/ui';

const KNOWN_OAUTH_ERRORS = new Set([
  'cancelled',
  'not_configured',
  'state_invalid',
  'email_not_verified',
  'account_disabled',
  'admin_auto_link_denied',
  'provider_error',
  'exchange_failed',
]);

export function LoginPage() {
  const { t } = useTranslation('auth');
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();
  const [isForgotModalOpen, setIsForgotModalOpen] = useState(false);
  const handledErrorRef = useRef<string | null>(null);

  useEffect(() => {
    const oauthError = params.get('oauthError');
    if (oauthError === null || handledErrorRef.current === oauthError) return;
    handledErrorRef.current = oauthError;

    const key = KNOWN_OAUTH_ERRORS.has(oauthError) ? oauthError : 'provider_error';
    showToast({ type: 'error', message: t(`oauth.errors.${key}`) });

    const cleaned = new URLSearchParams(params);
    cleaned.delete('oauthError');
    setParams(cleaned, { replace: true });
  }, [params, setParams, showToast, t]);

  return (
    <div className="bg-card text-foreground selection:bg-primary-light selection:text-primary flex h-dvh flex-col overflow-hidden">
      {/* 1. Phần thân trên: Split Screen 2 Cột phủ toàn màn hình */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-2">
        {/* Cột trái: Header (Logo + Cần hỗ trợ?) + Form Đăng nhập */}
        <div className="flex min-h-0 flex-col justify-between overflow-y-auto px-6 py-6 sm:px-10 lg:px-14">
          {/* Header chỉ có logo bên trái, Cần hỗ trợ? bên phải */}
          <AuthHeader />

          {/* Form đăng nhập căn giữa với khoảng đệm thoải mái */}
          <main className="my-auto flex flex-1 items-center justify-center py-6">
            <LoginForm
              onForgotPassword={() => {
                setIsForgotModalOpen(true);
              }}
            />
          </main>

          {/* Khoảng trống cân bằng phía dưới */}
          <div className="h-4" />
        </div>

        {/* Cột phải: Rectangle 103 (Ảnh đồi chè OCOP) cao bằng toàn màn hình */}
        <div className="hidden h-full w-full overflow-hidden lg:block">
          <LoginHeroBanner />
        </div>
      </div>

      {/* 2. Modal Quên mật khẩu */}
      <ForgotPasswordModal
        isOpen={isForgotModalOpen}
        onClose={() => {
          setIsForgotModalOpen(false);
        }}
      />
    </div>
  );
}
