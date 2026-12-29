import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Header } from '@/app/navigation/header';
import { Sidebar } from '@/app/navigation/sidebar';
import { AbilityProvider, useAuthStore } from '@/entities/session';

import { makeUser, makeVendorContext } from './fixtures/auth';

/**
 * The signed-in shell: the two pieces every working page is framed by.
 *
 * They are tested together because what they say has to agree — the sidebar
 * names the workspace, the app bar names the page inside it, and a change to
 * the nav registry moves both (docs/ai/decisions/0017-vo-ngoai-sidebar-va-app-bar.md).
 */

function renderInShell(ui: ReactElement, path: string) {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[path]}>
        <AbilityProvider>{ui}</AbilityProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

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
  // The bell asks for notifications; nothing here depends on the answer.
  vi.stubGlobal(
    'fetch',
    vi.fn(() => new Promise(() => undefined)),
  );
  signInAsVendorOwner();
});

afterEach(() => {
  vi.unstubAllGlobals();
  useAuthStore.getState().clearAuth();
  globalThis.document.documentElement.classList.remove('dark');
  globalThis.localStorage.clear();
});

describe('Sidebar', () => {
  it('names the workspace and the member role above the menu', () => {
    renderInShell(<Sidebar isCollapsed={false} onToggleCollapsed={() => undefined} />, '/vendor');

    expect(screen.getByText('Gian hàng', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText('Chủ gian hàng')).toBeInTheDocument();
  });

  it('offers the way back to the shop and the collapse control in the footer', () => {
    renderInShell(<Sidebar isCollapsed={false} onToggleCollapsed={() => undefined} />, '/vendor');

    expect(screen.getByRole('link', { name: 'Về trang bán hàng' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('button', { name: 'Đóng menu' })).toBeInTheDocument();
  });

  it('marks the current row with aria-current', () => {
    renderInShell(
      <Sidebar isCollapsed={false} onToggleCollapsed={() => undefined} />,
      '/vendor/products',
    );

    expect(screen.getByRole('link', { name: 'Sản phẩm' })).toHaveAttribute('aria-current', 'page');
  });
});

describe('Header', () => {
  it('shows the notification bell to a shop, and not to a platform desk', () => {
    const { unmount } = renderInShell(<Header onOpenSidebar={() => undefined} />, '/vendor');
    expect(screen.getByRole('button', { name: 'Thông báo' })).toBeInTheDocument();
    unmount();

    useAuthStore.getState().setAuth('token', makeUser({ role: 'PLATFORM_ADMIN' }));
    renderInShell(<Header onOpenSidebar={() => undefined} />, '/admin');
    expect(screen.queryByRole('button', { name: 'Thông báo' })).not.toBeInTheDocument();
  });

  it('reads the trail from the nav registry, group first', () => {
    renderInShell(<Header onOpenSidebar={() => undefined} />, '/vendor/products');

    const trail = screen.getByRole('navigation', { name: 'Đường dẫn trang' });
    expect(within(trail).getByText('Gian hàng')).toBeInTheDocument();
    expect(within(trail).getByText('Sản phẩm')).toBeInTheDocument();
  });

  it('keeps the trail on a detail path, which the parent row answers for', () => {
    renderInShell(<Header onOpenSidebar={() => undefined} />, '/admin/vendors/vendor-a');

    const trail = screen.getByRole('navigation', { name: 'Đường dẫn trang' });
    expect(within(trail).getByText('Quản trị sàn')).toBeInTheDocument();
  });

  it('toggles the dark class on the document root', async () => {
    const user = userEvent.setup();
    renderInShell(<Header onOpenSidebar={() => undefined} />, '/vendor');

    await user.click(screen.getByRole('button', { name: 'Chuyển sang nền tối' }));
    expect(globalThis.document.documentElement).toHaveClass('dark');

    await user.click(screen.getByRole('button', { name: 'Chuyển sang nền sáng' }));
    expect(globalThis.document.documentElement).not.toHaveClass('dark');
  });

  it('switches the interface language and keeps the choice', async () => {
    const user = userEvent.setup();
    renderInShell(<Header onOpenSidebar={() => undefined} />, '/vendor');

    await user.click(screen.getByRole('button', { name: 'Chuyển sang Tiếng Anh' }));

    expect(screen.getByRole('button', { name: 'Switch to Vietnamese' })).toBeInTheDocument();
    expect(globalThis.localStorage.getItem('ocopify_lang')).toBe('en');
  });
});
