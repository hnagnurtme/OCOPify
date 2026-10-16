import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ForgotPasswordModal, useChangePassword } from '@/features/auth';
import { useToast } from '@/shared/ui';

export function ProfilePasswordPage() {
  const { t } = useTranslation('profile');
  const { showToast } = useToast();
  const changePasswordMutation = useChangePassword();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [isForgotModalOpen, setIsForgotModalOpen] = useState(false);

  const handleSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();

    if (!currentPassword) {
      showToast({ type: 'error', message: 'Vui lòng nhập mật khẩu hiện tại' });
      return;
    }

    if (newPassword.length < 8) {
      showToast({ type: 'error', message: t('password.passwordLength') });
      return;
    }

    if (newPassword !== confirmPassword) {
      showToast({ type: 'error', message: t('password.passwordMismatch') });
      return;
    }

    changePasswordMutation.mutate(
      {
        currentPassword,
        newPassword,
      },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t('password.changeSuccess') });
          setCurrentPassword('');
          setNewPassword('');
          setConfirmPassword('');
        },
        onError: (err: { message?: string }) => {
          showToast({
            type: 'error',
            message: err.message ?? 'Mật khẩu hiện tại không đúng hoặc không hợp lệ',
          });
        },
      },
    );
  };

  return (
    <div>
      {/* Header */}
      <div className="border-b border-gray-100 pb-4">
        <h1 className="text-xl font-bold text-gray-900">{t('password.title')}</h1>
        <p className="mt-1 text-sm text-gray-500">{t('password.subtitle')}</p>
      </div>

      {/* Form Container */}
      <div className="pt-8">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Current Password */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label
              htmlFor="currentPasswordInput"
              className="w-36 shrink-0 text-sm text-gray-500 sm:text-right"
            >
              {t('password.currentPassword')}
            </label>
            <div className="sm:pl-6">
              <div className="relative w-full max-w-[380px]">
                <input
                  id="currentPasswordInput"
                  type={showCurrent ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value);
                  }}
                  placeholder="Nhập mật khẩu hiện tại"
                  className="w-full rounded-md border border-gray-200 px-3.5 py-2 pr-10 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setShowCurrent(!showCurrent);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="mt-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsForgotModalOpen(true);
                  }}
                  className="text-xs text-emerald-700 hover:underline"
                >
                  Quên mật khẩu?
                </button>
              </div>
            </div>
          </div>

          {/* New Password */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label
              htmlFor="newPasswordInput"
              className="w-36 shrink-0 text-sm text-gray-500 sm:text-right"
            >
              {t('password.newPassword')}
            </label>
            <div className="sm:pl-6">
              <div className="relative w-full max-w-[380px]">
                <input
                  id="newPasswordInput"
                  type={showNew ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                  }}
                  placeholder="Nhập mật khẩu mới"
                  className="w-full rounded-md border border-gray-200 px-3.5 py-2 pr-10 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setShowNew(!showNew);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Confirm Password */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label
              htmlFor="confirmPasswordInput"
              className="w-36 shrink-0 text-sm text-gray-500 sm:text-right"
            >
              {t('password.confirmPassword')}
            </label>
            <div className="sm:pl-6">
              <div className="relative w-full max-w-[380px]">
                <input
                  id="confirmPasswordInput"
                  type={showConfirm ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                  }}
                  placeholder="Nhập lại mật khẩu mới"
                  className="w-full rounded-md border border-gray-200 px-3.5 py-2 pr-10 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setShowConfirm(!showConfirm);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Submit Button */}
          <div className="sm:pl-42 pt-2">
            <button
              type="submit"
              disabled={changePasswordMutation.isPending}
              className="rounded-md bg-[#1E4D2B] px-8 py-2 text-sm font-medium text-white transition-colors hover:bg-[#166534] disabled:opacity-50"
            >
              {changePasswordMutation.isPending ? 'Đang cập nhật...' : t('password.confirmBtn')}
            </button>
          </div>
        </form>
      </div>

      <ForgotPasswordModal
        isOpen={isForgotModalOpen}
        onClose={() => {
          setIsForgotModalOpen(false);
        }}
      />
    </div>
  );
}
