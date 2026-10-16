import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import { VENDOR_APPLY_PATH } from '@/entities/vendor-application';
import { AuthHeader } from '@/features/auth/components/auth-header';
import { LoginHeroBanner } from '@/features/auth/components/login-hero-banner';
import { OtpModal } from '@/features/auth/components/otp-modal';
import { RegisterForm } from '@/features/auth/components/register-form';
import { RoleSelector } from '@/features/auth/components/role-selector';

export function RegisterPage() {
  const { t } = useTranslation('auth');
  const [isOtpModalOpen, setIsOtpModalOpen] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState('');

  /*
   * The intent lives in the URL, not in state: it is one `POST /auth/register`
   * either way and only the destination differs, so F5 after the OTP mail
   * arrives must not quietly turn an OCOP applicant back into a shopper
   * (plan §5.1).
   */
  const [params, setParams] = useSearchParams();
  const intent = params.get('intent') === 'vendor' ? 'vendor' : 'customer';

  return (
    <div className="bg-card text-foreground selection:bg-primary-light selection:text-primary flex h-dvh flex-col overflow-hidden">
      {/* 1. Phần thân trên: Split Screen 2 Cột phủ toàn màn hình */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-2">
        {/* Cột trái: Header + Form Đăng ký */}
        <div className="flex min-h-0 flex-col justify-between overflow-y-auto px-6 py-6 sm:px-10 lg:px-14">
          <AuthHeader />

          <main className="my-auto flex w-full flex-1 flex-col items-center justify-center gap-5 py-6">
            <div className="max-w-form w-full">
              <p id="register-role-question" className="text-label text-muted-foreground mb-2">
                {t('roles.question')}
              </p>
              <RoleSelector
                labelledBy="register-role-question"
                value={intent}
                onChange={(next) => {
                  const updated = new URLSearchParams(params);
                  if (next === 'vendor') updated.set('intent', 'vendor');
                  else updated.delete('intent');
                  setParams(updated, { replace: true });
                }}
              />
            </div>

            <RegisterForm
              onRegisterSuccess={(email) => {
                setRegisteredEmail(email);
                setIsOtpModalOpen(true);
              }}
            />
          </main>

          <div className="h-4" />
        </div>

        {/* Cột phải: Rectangle 103 (Ảnh đồi chè OCOP) cao bằng toàn màn hình */}
        <div className="hidden h-full w-full overflow-hidden lg:block">
          <LoginHeroBanner />
        </div>
      </div>

      {/* 2. Modal Xác thực OTP */}
      {/*
        An OCOP applicant is sent on to the wizard after signing in; a shopper
        lands wherever their role takes them. Verification itself does not sign
        anyone in, so the destination travels as `next` through the login page.
      */}
      <OtpModal
        isOpen={isOtpModalOpen}
        email={registeredEmail}
        {...(intent === 'vendor' ? { nextPath: VENDOR_APPLY_PATH } : {})}
        onClose={() => {
          setIsOtpModalOpen(false);
        }}
      />
    </div>
  );
}
