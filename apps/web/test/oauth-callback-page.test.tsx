import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/entities/session';
import { OAuthCallbackPage } from '@/features/auth';
import { ToastProvider } from '@/shared/ui';

const mutateMock = vi.fn();

vi.mock('@/features/auth/api/use-oauth-exchange', () => ({
  useOAuthExchange: () => ({
    mutate: mutateMock,
    isPending: false,
  }),
}));

function renderCallback(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/auth/oauth/callback" element={<OAuthCallbackPage />} />
            <Route path="/login" element={<div>LOGIN_PAGE</div>} />
            <Route path="/profile/password" element={<div>PROFILE_PASSWORD_PAGE</div>} />
            <Route path="/" element={<div>HOME_PAGE</div>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('OAuthCallbackPage', () => {
  beforeEach(() => {
    mutateMock.mockReset();
    useAuthStore.getState().clearAuth();
  });

  afterEach(() => {
    cleanup();
  });

  it('redirects back to /login when exchange code query param is missing', async () => {
    const view = renderCallback('/auth/oauth/callback');

    await waitFor(() => {
      expect(view.getByText('LOGIN_PAGE')).toBeInTheDocument();
    });
    expect(mutateMock).not.toHaveBeenCalled();
  });

  it('exchanges code once and navigates to redirectTo on success', async () => {
    mutateMock.mockImplementation(
      (
        _payload: { code: string },
        options?: { onSuccess?: (data: Record<string, unknown>) => void },
      ) => {
        options?.onSuccess?.({
          accessToken: 'jwt-123',
          user: {
            id: 'u-1',
            email: 'buyer@ocopify.vn',
            fullName: 'Buyer',
            role: 'CUSTOMER',
            hasPassword: false,
          },
          context: {
            activeVendorId: null,
            activeVendorRole: null,
            memberships: [],
            platformDesk: null,
          },
          redirectTo: '/profile/password',
        });
      },
    );

    const view = renderCallback('/auth/oauth/callback?code=one-time-exchange-code-123456');

    await waitFor(() => {
      expect(view.getByText('PROFILE_PASSWORD_PAGE')).toBeInTheDocument();
    });
    expect(mutateMock).toHaveBeenCalledTimes(1);
    expect(mutateMock).toHaveBeenCalledWith(
      { code: 'one-time-exchange-code-123456' },
      expect.any(Object),
    );
  });

  it('redirects back to /login when exchange fails', async () => {
    mutateMock.mockImplementation(
      (_payload: { code: string }, options?: { onError?: () => void }) => {
        options?.onError?.();
      },
    );

    const view = renderCallback('/auth/oauth/callback?code=expired-exchange-code-123456');

    await waitFor(() => {
      expect(view.getByText('LOGIN_PAGE')).toBeInTheDocument();
    });
  });
});
