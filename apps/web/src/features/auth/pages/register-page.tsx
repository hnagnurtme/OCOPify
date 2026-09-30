import { useState } from 'react';

import { AuthFooter } from '@/features/auth/components/auth-footer';
import { AuthHeader } from '@/features/auth/components/auth-header';
import { LoginHeroBanner } from '@/features/auth/components/login-hero-banner';
import { OtpModal } from '@/features/auth/components/otp-modal';
import { RegisterForm } from '@/features/auth/components/register-form';

export function RegisterPage() {
  const [isOtpModalOpen, setIsOtpModalOpen] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState('');

  return (
    <div className="bg-card text-foreground selection:bg-primary-light selection:text-primary flex min-h-screen flex-col">
      {/* 1. Phần thân trên: Split Screen 2 Cột với chiều cao thoáng đãng (720px) */}
      <div className="grid min-h-[580px] flex-1 grid-cols-1 lg:h-[720px] lg:max-h-[740px] lg:grid-cols-2">
        {/* Cột trái: Header + Form Đăng ký */}
        <div className="flex flex-col justify-between px-6 py-6 sm:px-10 lg:px-14">
          <AuthHeader />

          <main className="my-auto flex flex-1 items-center justify-center py-6">
            <RegisterForm
              onRegisterSuccess={(email) => {
                setRegisteredEmail(email);
                setIsOtpModalOpen(true);
              }}
            />
          </main>

          <div className="h-4" />
        </div>

        {/* Cột phải: Rectangle 103 (Ảnh đồi chè OCOP) với chiều cao đồng bộ 720px */}
        <div className="hidden h-full w-full overflow-hidden lg:block">
          <LoginHeroBanner />
        </div>
      </div>

      {/* 2. Footer 4 cột độc lập chuẩn Figma */}
      <AuthFooter />

      {/* 3. Modal Xác thực OTP */}
      <OtpModal
        isOpen={isOtpModalOpen}
        email={registeredEmail}
        onClose={() => {
          setIsOtpModalOpen(false);
        }}
      />
    </div>
  );
}
