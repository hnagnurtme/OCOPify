import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppLayout } from '@/app/layouts/app-layout';
import { isWorkspacePath, setTheme } from '@/app/theme/use-theme';
import { AbilityProvider, useAuthStore } from '@/entities/session';

import { makeUser, makeVendorContext } from './fixtures/auth';

function signInAsVendorOwner() {
  useAuthStore
    .getState()
    .setAuth(
      'token',
      makeUser({ fullName: 'Nguyễn Trung Anh', email: 'owner@htx.vn' }),
      makeVendorContext(),
    );
}

beforeEach(() => {
  // The header's bell asks for notifications; nothing here depends on the answer.
  vi.stubGlobal(
    'fetch',
    vi.fn(() => new Promise(() => undefined)),
  );
  signInAsVendorOwner();
  setTheme('light');
  globalThis.localStorage.clear();
  globalThis.document.documentElement.classList.remove('dark');
});

afterEach(() => {
  vi.unstubAllGlobals();
  useAuthStore.getState().clearAuth();
  setTheme('light');
  globalThis.localStorage.clear();
  globalThis.document.documentElement.classList.remove('dark');
});

describe('isWorkspacePath', () => {
  it('matches admin, vendor portal, and platform desk paths', () => {
    expect(isWorkspacePath('/admin')).toBe(true);
    expect(isWorkspacePath('/admin/products')).toBe(true);
    expect(isWorkspacePath('/vendor')).toBe(true);
    expect(isWorkspacePath('/vendor/chat')).toBe(true);
    expect(isWorkspacePath('/vendor/ai-assistant')).toBe(true);
    expect(isWorkspacePath('/compliance/applications')).toBe(true);
    expect(isWorkspacePath('/finance/escrow')).toBe(true);
    expect(isWorkspacePath('/disputes/cases')).toBe(true);
  });

  it('excludes customer storefront, public vendor shop, and onboarding wizard', () => {
    expect(isWorkspacePath('/')).toBe(false);
    expect(isWorkspacePath('/catalog')).toBe(false);
    expect(isWorkspacePath('/vendors/htx-tra-thai-nguyen')).toBe(false);
    expect(isWorkspacePath('/vendor/apply')).toBe(false);
    expect(isWorkspacePath('/vendor/apply/status')).toBe(false);
    expect(isWorkspacePath('/login')).toBe(false);
    expect(isWorkspacePath('/profile')).toBe(false);
  });
});

describe('useWorkspaceTheme scoping in AppLayout', () => {
  it('applies dark mode inside AppLayout and removes dark class when leaving for Customer Storefront', async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/vendor']}>
          <AbilityProvider>
            <Routes>
              <Route element={<AppLayout />}>
                <Route path="/vendor" element={<div>Vendor Dashboard</div>} />
              </Route>
              <Route path="/" element={<div>Customer Home</div>} />
            </Routes>
          </AbilityProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(globalThis.document.documentElement).not.toHaveClass('dark');

    await user.click(screen.getByRole('button', { name: 'Chuyển sang nền tối' }));
    expect(globalThis.document.documentElement).toHaveClass('dark');
    expect(globalThis.localStorage.getItem('ocopify_theme')).toBe('dark');

    // Navigate back to the public storefront via the sidebar link
    const backLinks = screen.getAllByRole('link', { name: 'Về trang bán hàng' });
    expect(backLinks[0]).toBeDefined();
    if (backLinks[0] !== undefined) {
      await user.click(backLinks[0]);
    }
    expect(screen.getByText('Customer Home')).toBeInTheDocument();
    expect(globalThis.document.documentElement).not.toHaveClass('dark');
  });

  it('syncs dark mode changes across tabs via storage events while mounted', () => {
    const { unmount } = render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/vendor']}>
          <AbilityProvider>
            <Routes>
              <Route element={<AppLayout />}>
                <Route path="/vendor" element={<div>Vendor Dashboard</div>} />
              </Route>
            </Routes>
          </AbilityProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(globalThis.document.documentElement).not.toHaveClass('dark');

    act(() => {
      globalThis.window.dispatchEvent(
        new StorageEvent('storage', { key: 'ocopify_theme', newValue: 'dark' }),
      );
    });

    expect(globalThis.document.documentElement).toHaveClass('dark');

    unmount();
    expect(globalThis.document.documentElement).not.toHaveClass('dark');
  });

  it('establishes positioning containment on the shell and main scroll pane so sr-only elements cannot scroll the viewport', () => {
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/admin']}>
          <AbilityProvider>
            <Routes>
              <Route element={<AppLayout />}>
                <Route path="/admin" element={<div>Admin Dashboard</div>} />
              </Route>
            </Routes>
          </AbilityProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const shell = container.firstElementChild;
    expect(shell).toHaveClass('relative', 'h-dvh', 'overflow-hidden');

    const main = screen.getByRole('main');
    expect(main).toHaveClass('relative', 'overflow-y-auto', 'overscroll-y-contain');
  });
});
