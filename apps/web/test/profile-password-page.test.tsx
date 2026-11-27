import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/entities/session';
import type * as AuthFeature from '@/features/auth';
import { ProfilePasswordPage } from '@/features/profile/pages/profile-password-page';
import type { UserProfileData } from '@/features/profile/types';
import { ToastProvider } from '@/shared/ui';

let mockProfile: UserProfileData;
const requestOtpMutate = vi.fn();
const setPasswordMutate = vi.fn();
const changePasswordMutate = vi.fn();

vi.mock('@/features/profile/api/use-user-profile', () => ({
  useUserProfile: () => ({ data: mockProfile }),
}));

vi.mock('@/features/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof AuthFeature>();
  return {
    ...actual,
    useRequestSetPasswordOtp: () => ({ mutate: requestOtpMutate, isPending: false }),
    useSetPassword: () => ({ mutate: setPasswordMutate, isPending: false }),
    useChangePassword: () => ({ mutate: changePasswordMutate, isPending: false }),
  };
});

function renderWithProviders(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('ProfilePasswordPage — Hybrid OAuth2 Set Password vs Change Password', () => {
  beforeEach(() => {
    requestOtpMutate.mockReset();
    setPasswordMutate.mockReset();
    changePasswordMutate.mockReset();
    useAuthStore.getState().clearAuth();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows Set Password mode with OTP when hasPassword is false', () => {
    mockProfile = {
      id: 'u-1',
      username: 'buyer',
      email: 'buyer@gmail.com',
      maskedEmail: 'bu***@gmail.com',
      fullName: 'Google Buyer',
      phoneNumber: null,
      maskedPhoneNumber: null,
      gender: null,
      dateOfBirth: null,
      avatarUrl: null,
      role: 'CUSTOMER',
      vendorId: null,
      hasPassword: false,
      linkedProviders: ['GOOGLE'],
    };

    renderWithProviders(<ProfilePasswordPage />);

    expect(screen.getByLabelText('Mã xác thực OTP')).toBeInTheDocument();
    expect(screen.queryByLabelText('Mật khẩu hiện tại')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Gửi mã OTP về email' }));
    expect(requestOtpMutate).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText('Mã xác thực OTP'), { target: { value: '123456' } });
    fireEvent.change(screen.getByLabelText('Mật khẩu mới'), {
      target: { value: 'HybridPass123!' },
    });
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu'), {
      target: { value: 'HybridPass123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Thiết lập mật khẩu' }));

    expect(setPasswordMutate).toHaveBeenCalledWith(
      { otp: '123456', newPassword: 'HybridPass123!' },
      expect.any(Object),
    );
  });

  it('shows standard Change Password form when hasPassword is true', () => {
    mockProfile = {
      id: 'u-2',
      username: 'hybrid',
      email: 'hybrid@gmail.com',
      maskedEmail: 'hy****@gmail.com',
      fullName: 'Hybrid User',
      phoneNumber: null,
      maskedPhoneNumber: null,
      gender: null,
      dateOfBirth: null,
      avatarUrl: null,
      role: 'CUSTOMER',
      vendorId: null,
      hasPassword: true,
      linkedProviders: ['GOOGLE'],
    };

    renderWithProviders(<ProfilePasswordPage />);

    expect(screen.getByLabelText('Mật khẩu hiện tại')).toBeInTheDocument();
    expect(screen.queryByLabelText('Mã xác thực OTP')).not.toBeInTheDocument();
  });
});
