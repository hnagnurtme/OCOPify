import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { AdminUsersPage } from '@/features/admin-users';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import { ToastProvider } from '@/shared/ui';

import { ADMIN_SELF, USER_A, USER_B, json, makeWireUser } from './fixtures/admin-users';
import { makeSessionContext, makeUser } from './fixtures/auth';

/*
 * Lane admin-users: the list of `/admin/users` (DR-0011, plan/04 §5.3, T8). The six
 * table states, filters that reach the URL and are read back from it, the phone
 * shown only in its masked form, and no sortable column.
 */

type Row = ReturnType<typeof makeWireUser>;

const rows: Row[] = [
  makeWireUser(),
  makeWireUser({
    id: USER_B,
    email: 'tran.thi.b@example.test',
    fullName: 'Trần Thị B',
    phoneMasked: '091•••••21',
    role: 'PLATFORM_ADMIN',
    platformDesk: 'FINANCE',
    isActive: false,
    isEmailVerified: false,
  }),
];

interface ListMock {
  items: Row[];
  fail?: boolean;
}

function mockApi(state: ListMock) {
  const fetchMock = vi.fn(async (url: string) => {
    await Promise.resolve();
    const parsed = new URL(url, 'http://localhost');
    if (parsed.pathname.endsWith('/admin/users')) {
      if (state.fail === true) {
        return json(
          { type: 'x', title: 'boom', status: 500, detail: 'boom', code: 'INTERNAL_ERROR' },
          500,
        );
      }
      return json({
        data: state.items,
        meta: {
          page: 1,
          limit: 20,
          total: state.items.length,
          totalPages: state.items.length === 0 ? 0 : 1,
        },
      });
    }
    throw new Error(`Unmocked GET ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="search">{location.search}</output>;
}

function renderPage(route = '/admin/users') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AbilityProvider>
          <ToastProvider>
            <AdminUsersPage />
            <LocationProbe />
          </ToastProvider>
        </AbilityProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function listUrls(fetchMock: ReturnType<typeof mockApi>): URL[] {
  return fetchMock.mock.calls
    .map(([url]) => new URL(url, 'http://localhost'))
    .filter((url) => url.pathname.endsWith('/admin/users'));
}

describe('admin-users — list', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    setTokenProvider(() => 'token');
    useAuthStore.setState({
      status: 'authenticated',
      accessToken: 'token',
      user: makeUser({ id: ADMIN_SELF, role: 'PLATFORM_ADMIN' }),
      sessionContext: makeSessionContext(),
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows a skeleton while loading, then the rows', async () => {
    mockApi({ items: rows });
    renderPage();

    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(await screen.findByText('Nguyễn Văn A')).toBeInTheDocument();
    expect(screen.getByText('tran.thi.b@example.test')).toBeInTheDocument();
  });

  it('renders the role, the desk of a staff member and the status of each row', async () => {
    mockApi({ items: rows });
    renderPage();

    await screen.findByText('Nguyễn Văn A');
    const table = screen.getByRole('table');
    expect(within(table).getByText('Khách hàng')).toBeInTheDocument();
    expect(within(table).getByText('Quản trị sàn')).toBeInTheDocument();
    expect(within(table).getByText('Bàn kế toán')).toBeInTheDocument();
    expect(within(table).getByText('Đang hoạt động')).toBeInTheDocument();
    expect(within(table).getByText('Đã vô hiệu')).toBeInTheDocument();
  });

  it('shows the phone only in its masked form and offers no reveal control on the list', async () => {
    mockApi({ items: rows });
    renderPage();

    await screen.findByText('Nguyễn Văn A');
    expect(screen.getByText('090•••••67')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hiện số/ })).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/0901234567/);
  });

  it('has no sortable column header', async () => {
    mockApi({ items: rows });
    renderPage();

    await screen.findByText('Nguyễn Văn A');
    const headers = within(screen.getByRole('table')).getAllByRole('columnheader');
    for (const header of headers) {
      expect(within(header).queryByRole('button')).toBeNull();
      expect(header).not.toHaveAttribute('aria-sort');
    }
  });

  it('shows the first-use empty state when nobody is listed and no filter is on', async () => {
    mockApi({ items: [] });
    renderPage();

    expect(await screen.findByText('Chưa có người dùng nào')).toBeInTheDocument();
  });

  it('shows "no results" with a clear button when a filter matches nobody', async () => {
    mockApi({ items: [] });
    renderPage('/admin/users?role=CUSTOMER');

    expect(await screen.findByText('Không có người dùng khớp')).toBeInTheDocument();
    // One clear-all in the chip strip, one in the empty state: both reset the same URL.
    fireEvent.click(screen.getAllByRole('button', { name: 'Xoá bộ lọc' })[0]!);
    await waitFor(() => {
      expect(screen.getByTestId('search')).toHaveTextContent('');
    });
  });

  it('shows the error state with a retry', async () => {
    const fetchMock = mockApi({ items: [], fail: true });
    renderPage();

    expect(await screen.findByText('Không tải được danh sách người dùng')).toBeInTheDocument();
    const before = listUrls(fetchMock).length;
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => {
      expect(listUrls(fetchMock).length).toBeGreaterThan(before);
    });
  });

  it('keeps the rows on screen while a filter reloads them', async () => {
    mockApi({ items: rows });
    renderPage();
    await screen.findByText('Nguyễn Văn A');

    fireEvent.change(screen.getByRole('combobox', { name: 'Vai trò' }), {
      target: { value: 'CUSTOMER' },
    });

    expect(screen.getByText('Nguyễn Văn A')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('search')).toHaveTextContent('?role=CUSTOMER');
    });
  });

  it('writes filters to the URL, and reads them back into the request', async () => {
    const fetchMock = mockApi({ items: rows });
    renderPage('/admin/users?role=PLATFORM_ADMIN&active=false&verified=true&page=1');

    await screen.findByText('Nguyễn Văn A');
    const request = listUrls(fetchMock).at(-1);
    expect(request?.searchParams.get('role')).toBe('PLATFORM_ADMIN');
    expect(request?.searchParams.get('isActive')).toBe('false');
    expect(request?.searchParams.get('isEmailVerified')).toBe('true');
    expect(screen.getByRole('combobox', { name: 'Vai trò' })).toHaveValue('PLATFORM_ADMIN');
  });

  it('changing a filter drops the page and the open panel from the URL', async () => {
    mockApi({ items: rows });
    renderPage(`/admin/users?page=3&user=${USER_A}`);

    await screen.findByText('Nguyễn Văn A');
    fireEvent.change(screen.getByRole('combobox', { name: 'Trạng thái' }), {
      target: { value: 'true' },
    });

    await waitFor(() => {
      expect(screen.getByTestId('search')).toHaveTextContent('?active=true');
    });
  });

  it('puts a typed search into ?q= and ignores a malformed user id in the URL', async () => {
    mockApi({ items: rows });
    renderPage('/admin/users?user=not-a-uuid');
    await screen.findByText('Nguyễn Văn A');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Tìm người dùng' }), {
      target: { value: 'tran' },
    });
    await waitFor(() => {
      expect(screen.getByTestId('search')).toHaveTextContent('?q=tran');
    });
  });
});
