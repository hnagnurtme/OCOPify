import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { StorefrontHeader } from '@/features/home';

import { makeUser, makeVendorContext } from './fixtures/auth';

function renderHeader() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <AbilityProvider>
          <StorefrontHeader />
        </AbilityProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
  useAuthStore.getState().setAuth('token', makeUser(), makeVendorContext());
});

afterEach(() => {
  useAuthStore.getState().clearAuth();
  vi.unstubAllGlobals();
});

describe('StorefrontHeader collapsed menu', () => {
  it('opens every section and the shop link, and closes when a link is followed', async () => {
    const user = userEvent.setup();
    renderHeader();
    await user.click(screen.getByRole('button', { name: 'Mở menu' }));

    const menu = screen.getByRole('navigation', { name: 'Menu' });
    expect(within(menu).getByRole('link', { name: 'Kênh Người Bán HTX' })).toHaveAttribute(
      'href',
      '/vendor',
    );
    expect(within(menu).getByRole('link', { name: 'OCOP 5 Sao Quốc Gia' })).toBeInTheDocument();

    await user.click(within(menu).getByRole('link', { name: 'Câu chuyện' }));
    expect(screen.queryByRole('navigation', { name: 'Menu' })).not.toBeInTheDocument();
  });

  it('closes on Escape', async () => {
    const user = userEvent.setup();
    renderHeader();
    await user.click(screen.getByRole('button', { name: 'Mở menu' }));
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('navigation', { name: 'Menu' })).not.toBeInTheDocument();
  });
});
