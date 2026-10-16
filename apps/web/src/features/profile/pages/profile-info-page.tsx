import { useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuthStore } from '@/entities/session';
import {
  USER_PROFILE_QUERY_KEY,
  useUpdateProfile,
  useUploadAvatar,
  useUserProfile,
} from '@/features/profile/api';
import type { UserProfileData } from '@/features/profile/types';
import { useToast } from '@/shared/ui';

export function ProfileInfoPage() {
  const { t } = useTranslation('profile');
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);

  const { data: profile, isLoading } = useUserProfile();
  const updateProfileMutation = useUpdateProfile();
  const uploadAvatarMutation = useUploadAvatar();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [gender, setGender] = useState<'MALE' | 'FEMALE' | 'OTHER'>('MALE');
  const [day, setDay] = useState('15');
  const [month, setMonth] = useState('8');
  const [year, setYear] = useState('1990');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName);
      setPhoneNumber(profile.phoneNumber ?? '');
      if (profile.gender) setGender(profile.gender);
      if (profile.avatarUrl) setAvatarPreview(profile.avatarUrl);

      if (profile.dateOfBirth) {
        const parts = profile.dateOfBirth.split('-');
        if (parts.length === 3) {
          setYear(parts[0] ?? '1990');
          setMonth(String(Number(parts[1]) || 1));
          setDay(String(Number(parts[2]) || 1));
        }
      }
    }
  }, [profile]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    if (file.size > 5 * 1024 * 1024) {
      showToast({ type: 'error', message: t('info.avatarTooLarge') });
      return;
    }

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast({ type: 'error', message: t('info.avatarInvalidFormat') });
      return;
    }

    setUploadProgress(0);
    uploadAvatarMutation.mutate(
      {
        file,
        onProgress: (percent) => {
          setUploadProgress(percent);
        },
      },
      {
        onSuccess: (publicUrl) => {
          setAvatarPreview(publicUrl);
          showToast({ type: 'success', message: t('info.avatarUploadSuccess') });

          // Cập nhật ngay lập tức avatar trên authStore và user-profile cache để Header cập nhật tức thì
          if (currentUser) {
            setUser({
              ...currentUser,
              avatarUrl: publicUrl,
            });
          }
          queryClient.setQueryData(USER_PROFILE_QUERY_KEY, (old: UserProfileData | undefined) =>
            old ? { ...old, avatarUrl: publicUrl } : undefined,
          );
        },
        onError: (err) => {
          const message = err instanceof Error ? err.message : t('info.avatarUploadFailed');
          showToast({ type: 'error', message });
        },
      },
    );
  };

  const handleSave = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      showToast({ type: 'error', message: 'Vui lòng nhập tên của bạn' });
      return;
    }

    const formattedMonth = month.padStart(2, '0');
    const formattedDay = day.padStart(2, '0');
    const dateOfBirth = `${year}-${formattedMonth}-${formattedDay}`;

    updateProfileMutation.mutate(
      {
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim() || null,
        gender,
        dateOfBirth,
        avatarUrl: avatarPreview,
      },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t('info.updateSuccess') });
        },
        onError: (err) => {
          showToast({ type: 'error', message: err.message || t('info.updateFailed') });
        },
      },
    );
  };

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="border-primary h-8 w-8 animate-spin rounded-full border-2 border-t-transparent" />
      </div>
    );
  }

  const days = Array.from({ length: 31 }, (_, i) => String(i + 1));
  const months = Array.from({ length: 12 }, (_, i) => String(i + 1));
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 80 }, (_, i) => String(currentYear - i));

  return (
    <div>
      {/* 1. Page Header */}
      <div className="border-b border-gray-100 pb-4">
        <h1 className="text-xl font-bold text-gray-900">{t('info.title')}</h1>
        <p className="mt-1 text-sm text-gray-500">{t('info.subtitle')}</p>
      </div>

      {/* 2. Main Content Split: Form on Left, Avatar on Right */}
      <div className="flex flex-col-reverse gap-10 pt-8 lg:flex-row lg:items-start">
        {/* Left: Form */}
        <form onSubmit={handleSave} className="flex-1 space-y-6">
          {/* Tên đăng nhập */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="w-32 shrink-0 text-sm text-gray-500 sm:text-right">
              {t('info.username')}
            </span>
            <div className="sm:pl-6">
              <span className="text-sm font-medium text-gray-900">
                {profile?.username ?? 'user'}
              </span>
            </div>
          </div>

          {/* Tên */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label
              htmlFor="fullNameInput"
              className="w-32 shrink-0 text-sm text-gray-500 sm:text-right"
            >
              {t('info.name')}
            </label>
            <div className="sm:pl-6">
              <input
                id="fullNameInput"
                type="text"
                required
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                }}
                placeholder={t('info.namePlaceholder')}
                className="w-full max-w-[380px] rounded-md border border-gray-200 px-3.5 py-2 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B]"
              />
            </div>
          </div>

          {/* Email */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="w-32 shrink-0 text-sm text-gray-500 sm:text-right">
              {t('info.email')}
            </span>
            <div className="sm:pl-6">
              <span className="text-sm font-medium text-gray-900">
                {profile?.maskedEmail ?? profile?.email}
              </span>
            </div>
          </div>

          {/* Số điện thoại */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label
              htmlFor="phoneNumberInput"
              className="w-32 shrink-0 text-sm text-gray-500 sm:text-right"
            >
              {t('info.phone')}
            </label>
            <div className="sm:pl-6">
              <input
                id="phoneNumberInput"
                type="text"
                value={phoneNumber}
                onChange={(e) => {
                  setPhoneNumber(e.target.value);
                }}
                placeholder="VD: 0987654321"
                className="w-full max-w-[380px] rounded-md border border-gray-200 px-3.5 py-2 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B]"
              />
            </div>
          </div>

          {/* Giới tính (Radio) */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="w-32 shrink-0 text-sm text-gray-500 sm:text-right">
              {t('info.gender')}
            </span>
            <div className="flex items-center gap-6 sm:pl-6">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                <input
                  type="radio"
                  name="gender"
                  value="MALE"
                  checked={gender === 'MALE'}
                  onChange={() => {
                    setGender('MALE');
                  }}
                  className="accent-[#1E4D2B]"
                />
                <span>{t('info.male')}</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                <input
                  type="radio"
                  name="gender"
                  value="FEMALE"
                  checked={gender === 'FEMALE'}
                  onChange={() => {
                    setGender('FEMALE');
                  }}
                  className="accent-[#1E4D2B]"
                />
                <span>{t('info.female')}</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                <input
                  type="radio"
                  name="gender"
                  value="OTHER"
                  checked={gender === 'OTHER'}
                  onChange={() => {
                    setGender('OTHER');
                  }}
                  className="accent-[#1E4D2B]"
                />
                <span>{t('info.other')}</span>
              </label>
            </div>
          </div>

          {/* Ngày sinh (3 Selects) */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="w-32 shrink-0 text-sm text-gray-500 sm:text-right">
              {t('info.dob')}
            </span>
            <div className="flex items-center gap-3 sm:pl-6">
              <select
                aria-label={t('info.day')}
                value={day}
                onChange={(e) => {
                  setDay(e.target.value);
                }}
                className="rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none transition-colors focus:border-[#1E4D2B]"
              >
                {days.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                aria-label={t('info.month')}
                value={month}
                onChange={(e) => {
                  setMonth(e.target.value);
                }}
                className="rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none transition-colors focus:border-[#1E4D2B]"
              >
                {months.map((m) => (
                  <option key={m} value={m}>
                    {t('info.month')} {m}
                  </option>
                ))}
              </select>

              <select
                aria-label={t('info.year')}
                value={year}
                onChange={(e) => {
                  setYear(e.target.value);
                }}
                className="rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none transition-colors focus:border-[#1E4D2B]"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Nút Lưu */}
          <div className="sm:pl-38 pt-2">
            <button
              type="submit"
              disabled={updateProfileMutation.isPending || uploadAvatarMutation.isPending}
              className="rounded-md bg-[#1E4D2B] px-8 py-2 text-sm font-medium text-white transition-colors hover:bg-[#166534] disabled:opacity-50"
            >
              {updateProfileMutation.isPending ? t('info.saving') : t('info.save')}
            </button>
          </div>
        </form>

        {/* Right: Avatar Preview & Upload */}
        <div className="flex flex-col items-center justify-center border-t pt-8 lg:min-w-[280px] lg:border-l lg:border-t-0 lg:border-gray-100 lg:pl-12 lg:pt-0">
          <div className="relative flex h-32 w-32 items-center justify-center overflow-hidden rounded-full border border-gray-200 bg-slate-100">
            {avatarPreview ? (
              <img
                src={avatarPreview}
                alt={fullName || 'Avatar'}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-3xl font-bold text-emerald-800">
                {fullName ? fullName.charAt(0).toUpperCase() : 'U'}
              </span>
            )}

            {uploadAvatarMutation.isPending && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 text-white">
                <Loader2 className="h-6 w-6 animate-spin text-white" />
                <span className="mt-1 text-xs font-semibold">{uploadProgress}%</span>
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".jpeg,.jpg,.png,.webp"
            className="hidden"
            onChange={handleImageChange}
          />

          <button
            type="button"
            disabled={uploadAvatarMutation.isPending}
            onClick={() => fileInputRef.current?.click()}
            className="shadow-2xs mt-4 rounded-md border border-gray-300 bg-white px-5 py-1.5 text-sm font-normal text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
          >
            {uploadAvatarMutation.isPending ? t('info.avatarUploading') : t('info.selectImage')}
          </button>

          <p className="mt-3 whitespace-pre-line text-center text-xs leading-relaxed text-gray-400">
            {t('info.imageConstraint')}
          </p>
        </div>
      </div>
    </div>
  );
}
