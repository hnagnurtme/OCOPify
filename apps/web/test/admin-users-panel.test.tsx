import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { AdminUsersPage } from '@/features/admin-users';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import { ToastProvider } from '@/shared/ui';

import { ADMIN_SELF, USER_A, USER_B, json, makeWireUser } from './fixtures/admin-users';
import { makeSessionContext, makeUser } from './fixtures/auth';

/*
 * Lane admin-users: the detail `SidePanel` and its three actions (DR-0011, plan/04
 * §5.4, T9). Focus goes back to the opener, the reason dialogs refuse fewer than
 * five characters, the phone is revealed through an audited call and not before,
 * a vendor role cannot be changed from here, and nobody can act on themselves.
 */

type Row = ReturnType<typeof makeWireUser>;

interface Call {
  method: string;
  path: string;
  body: unknown;
}

function mockApi(users: Row[]) {
  const calls: Call[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    await Promise.resolve();
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = new URL(url, 'http://localhost').pathname;
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ method, path, body });

    if (method === 'GET' && path.endsWith('/admin/users')) {
      return json({
        data: users,
        meta: { page: 1, limit: 20, total: users.length, totalPages: 1 },
      });
    }
    const id = path.split('/')[5] ?? '';
    const user = users.find((candidate) => candidate.id === id);
    if (method === 'GET' && user !== undefined) return json({ data: user });
    if (path.endsWith('/reveal-phone')) return json({ data: { phoneNumber: '0901234567' } });
    if (path.endsWith('/password-reset')) return new Response(null, { status: 204 });
    if (path.endsWith('/status') || path.endsWith('/role') || path.endsWith('/desk')) {
      return json({ data: user ?? makeWireUser() });
    }
    throw new Error(`Unmocked ${method} ${path}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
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
          </ToastProvider>
        </AbilityProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function openPanelFor(name: string) {
  const link = await screen.findByRole('link', { name });
  // A real click focuses the link first; `fireEvent.click` does not.
  link.focus();
  fireEvent.click(link);
  const panel = await screen.findByRole('dialog');
  await within(panel).findByText('Email');
  return { link, panel };
}

describe('admin-users — detail panel and actions', () => {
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

  it('opens from the row link, shows the detail, and gives focus back to the opener on close', async () => {
    mockApi([makeWireUser()]);
    renderPage();

    const { link, panel } = await openPanelFor('Nguyễn Văn A');
    expect(within(panel).getByText('nguyen.van.a@example.test')).toBeInTheDocument();
    expect(within(panel).getByText('090•••••67')).toBeInTheDocument();

    fireEvent.click(within(panel).getByRole('button', { name: 'Đóng' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(link).toHaveFocus();
  });

  it('keeps the open panel across a reload: the user id is in the URL', async () => {
    mockApi([makeWireUser()]);
    renderPage(`/admin/users?user=${USER_A}`);

    const panel = await screen.findByRole('dialog');
    expect(await within(panel).findByText('nguyen.van.a@example.test')).toBeInTheDocument();
  });

  it('shows the desk of a staff member with a change action for another admin', async () => {
    mockApi([
      makeWireUser({
        id: USER_B,
        fullName: 'Trần Thị B',
        role: 'PLATFORM_ADMIN',
        platformDesk: 'FINANCE',
      }),
    ]);
    renderPage(`/admin/users?user=${USER_B}`);

    const panel = await screen.findByRole('dialog');
    expect(await within(panel).findByText('Bàn kế toán')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Đổi bàn' })).toBeEnabled();
  });

  it('offers no desk change for a customer', async () => {
    mockApi([makeWireUser()]);
    renderPage(`/admin/users?user=${USER_A}`);

    const panel = await screen.findByRole('dialog');
    await within(panel).findByText('Email');
    expect(within(panel).queryByRole('button', { name: 'Đổi bàn' })).not.toBeInTheDocument();
  });

  it('sends the chosen desk and reason from the desk dialog, with nothing preselected', async () => {
    const calls = mockApi([
      makeWireUser({ id: USER_B, role: 'PLATFORM_ADMIN', platformDesk: 'FINANCE' }),
    ]);
    renderPage(`/admin/users?user=${USER_B}`);
    const panel = await screen.findByRole('dialog');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Đổi bàn' }));

    const dialog = (await screen.findAllByRole('dialog')).at(-1);
    if (dialog === undefined) throw new Error('dialog missing');
    expect(
      within(dialog).getByText(/phiên đăng nhập hiện tại của người này bị thu hồi/),
    ).toBeInTheDocument();
    const select = within(dialog).getByRole('combobox', { name: /Bàn nghiệp vụ/ });
    expect(select).toHaveValue('');

    fireEvent.change(within(dialog).getByLabelText(/Lý do/), {
      target: { value: 'Luân chuyển bàn' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đổi bàn' }));
    expect(await within(dialog).findByText('Hãy chọn một bàn.')).toBeInTheDocument();
    expect(calls.some((call) => call.path.endsWith('/desk'))).toBe(false);

    fireEvent.change(select, { target: { value: 'DISPUTE' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đổi bàn' }));
    await waitFor(() => {
      expect(calls.find((call) => call.path.endsWith('/desk'))?.body).toEqual({
        platformDesk: 'DISPUTE',
        reason: 'Luân chuyển bàn',
      });
    });
  });

  it('asks a second confirmation before moving someone to the full admin, then sends null', async () => {
    const calls = mockApi([
      makeWireUser({ id: USER_B, role: 'PLATFORM_ADMIN', platformDesk: 'FINANCE' }),
    ]);
    renderPage(`/admin/users?user=${USER_B}`);
    const panel = await screen.findByRole('dialog');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Đổi bàn' }));

    const dialog = (await screen.findAllByRole('dialog')).at(-1);
    if (dialog === undefined) throw new Error('dialog missing');
    fireEvent.change(within(dialog).getByRole('combobox', { name: /Bàn nghiệp vụ/ }), {
      target: { value: 'FULL' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: 'Lên quản trị' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đổi bàn' }));

    expect(await within(dialog).findByText(/toàn quyền trên sàn/)).toBeInTheDocument();
    expect(calls.some((call) => call.path.endsWith('/desk'))).toBe(false);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận cấp toàn quyền' }));
    await waitFor(() => {
      expect(calls.find((call) => call.path.endsWith('/desk'))?.body).toEqual({
        platformDesk: null,
        reason: 'Lên quản trị',
      });
    });
  });

  it('lists shop memberships', async () => {
    mockApi([
      makeWireUser({
        role: 'VENDOR_ADMIN',
        vendorId: USER_B,
        vendorName: 'HTX Chè Cầu Đất',
        memberships: [
          { vendorId: USER_B, vendorName: 'HTX Chè Cầu Đất', role: 'OWNER', status: 'ACTIVE' },
        ],
      }),
    ]);
    renderPage(`/admin/users?user=${USER_A}`);

    const panel = await screen.findByRole('dialog');
    expect(await within(panel).findByText('Chủ nhiệm')).toBeInTheDocument();
  });

  it('reveals the phone through one POST, only after the click, and hides it again', async () => {
    const calls = mockApi([makeWireUser()]);
    renderPage(`/admin/users?user=${USER_A}`);
    const panel = await screen.findByRole('dialog');
    const reveal = await within(panel).findByRole('button', { name: 'Hiện số' });

    expect(calls.some((call) => call.path.endsWith('/reveal-phone'))).toBe(false);
    expect(reveal).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(reveal);
    expect(await within(panel).findByText('0901234567')).toBeInTheDocument();
    expect(calls.filter((call) => call.path.endsWith('/reveal-phone'))).toHaveLength(1);

    const hide = within(panel).getByRole('button', { name: 'Ẩn số' });
    expect(hide).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(hide);
    await waitFor(() => {
      expect(within(panel).queryByText('0901234567')).not.toBeInTheDocument();
    });
  });

  it('refuses a deactivation reason under five characters, then sends status and reason', async () => {
    const calls = mockApi([makeWireUser()]);
    renderPage(`/admin/users?user=${USER_A}`);
    const panel = await screen.findByRole('dialog');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Vô hiệu hoá' }));

    const dialog = (await screen.findAllByRole('dialog')).at(-1);
    if (dialog === undefined) throw new Error('dialog missing');
    expect(within(dialog).getByText(/mọi phiên đang mở bị thu hồi/)).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: 'ngắn' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Vô hiệu hoá' }));
    expect(await within(dialog).findByText('Lý do cần ít nhất 5 ký tự.')).toBeInTheDocument();
    expect(calls.some((call) => call.method === 'PATCH')).toBe(false);

    fireEvent.change(within(dialog).getByLabelText(/Lý do/), {
      target: { value: '  Bị báo cáo gian lận  ' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Vô hiệu hoá' }));

    await waitFor(() => {
      expect(calls.find((call) => call.path.endsWith('/status'))?.body).toEqual({
        isActive: false,
        reason: 'Bị báo cáo gian lận',
      });
    });
  });

  it('offers only the other role in the role dialog, blocks a short reason, and requires a desk to promote', async () => {
    const calls = mockApi([makeWireUser()]);
    renderPage(`/admin/users?user=${USER_A}`);
    const panel = await screen.findByRole('dialog');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Đổi vai trò' }));

    const dialog = (await screen.findAllByRole('dialog')).at(-1);
    if (dialog === undefined) throw new Error('dialog missing');
    const select = within(dialog).getByRole('combobox', { name: /Vai trò mới/ });
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Quản trị sàn']);

    const deskSelect = within(dialog).getByRole('combobox', { name: /Bàn nghiệp vụ/ });
    expect(deskSelect).toHaveValue('');
    expect(
      within(deskSelect)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Chọn bàn', 'Kiểm duyệt', 'Kế toán', 'Phân xử', 'Quản trị tổng']);

    fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: 'abc' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đổi vai trò' }));
    expect(await within(dialog).findByText('Lý do cần ít nhất 5 ký tự.')).toBeInTheDocument();
    expect(within(dialog).getByText('Hãy chọn một bàn.')).toBeInTheDocument();
    expect(calls.some((call) => call.path.endsWith('/role'))).toBe(false);

    fireEvent.change(deskSelect, { target: { value: 'COMPLIANCE' } });
    fireEvent.change(within(dialog).getByLabelText(/Lý do/), {
      target: { value: 'Bổ nhiệm bàn mới' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đổi vai trò' }));
    await waitFor(() => {
      expect(calls.find((call) => call.path.endsWith('/role'))?.body).toEqual({
        role: 'PLATFORM_ADMIN',
        platformDesk: 'COMPLIANCE',
        reason: 'Bổ nhiệm bàn mới',
      });
    });
  });

  it('adds a confirm step when promoting to the full admin, then sends platformDesk null', async () => {
    const calls = mockApi([makeWireUser()]);
    renderPage(`/admin/users?user=${USER_A}`);
    const panel = await screen.findByRole('dialog');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Đổi vai trò' }));

    const dialog = (await screen.findAllByRole('dialog')).at(-1);
    if (dialog === undefined) throw new Error('dialog missing');
    fireEvent.change(within(dialog).getByRole('combobox', { name: /Bàn nghiệp vụ/ }), {
      target: { value: 'FULL' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Lý do/), {
      target: { value: 'Bổ nhiệm tổng' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đổi vai trò' }));

    expect(await within(dialog).findByText(/toàn quyền trên sàn/)).toBeInTheDocument();
    expect(calls.some((call) => call.path.endsWith('/role'))).toBe(false);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận cấp toàn quyền' }));
    await waitFor(() => {
      expect(calls.find((call) => call.path.endsWith('/role'))?.body).toEqual({
        role: 'PLATFORM_ADMIN',
        platformDesk: null,
        reason: 'Bổ nhiệm tổng',
      });
    });
  });

  it('demotes without a desk field and sends no platformDesk', async () => {
    const calls = mockApi([
      makeWireUser({ id: USER_B, role: 'PLATFORM_ADMIN', platformDesk: 'FINANCE' }),
    ]);
    renderPage(`/admin/users?user=${USER_B}`);
    const panel = await screen.findByRole('dialog');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Đổi vai trò' }));

    const dialog = (await screen.findAllByRole('dialog')).at(-1);
    if (dialog === undefined) throw new Error('dialog missing');
    expect(
      within(dialog).queryByRole('combobox', { name: /Bàn nghiệp vụ/ }),
    ).not.toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: 'Nghỉ việc' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đổi vai trò' }));
    await waitFor(() => {
      expect(calls.find((call) => call.path.endsWith('/role'))?.body).toEqual({
        role: 'CUSTOMER',
        reason: 'Nghỉ việc',
      });
    });
  });

  it('disables the role change for a shop role and explains why', async () => {
    mockApi([makeWireUser({ role: 'VENDOR_STAFF', vendorId: USER_B, vendorName: 'HTX A' })]);
    renderPage(`/admin/users?user=${USER_A}`);
    const panel = await screen.findByRole('dialog');

    expect(await within(panel).findByRole('button', { name: 'Đổi vai trò' })).toBeDisabled();
    expect(
      within(panel).getByText(/Vai trò gian hàng không đổi được ở màn này/),
    ).toBeInTheDocument();
  });

  it('disables deactivating and changing the role of the signed-in admin', async () => {
    mockApi([makeWireUser({ id: ADMIN_SELF, fullName: 'Quản Trị Viên', role: 'PLATFORM_ADMIN' })]);
    renderPage(`/admin/users?user=${ADMIN_SELF}`);
    const panel = await screen.findByRole('dialog');

    expect(await within(panel).findByRole('button', { name: 'Vô hiệu hoá' })).toBeDisabled();
    expect(within(panel).getByRole('button', { name: 'Đổi vai trò' })).toBeDisabled();
    expect(within(panel).getByRole('button', { name: 'Đổi bàn' })).toBeDisabled();
  });

  it('sends the reset mail request and says the same thing whatever the account state', async () => {
    const calls = mockApi([makeWireUser({ isEmailVerified: false })]);
    renderPage(`/admin/users?user=${USER_A}`);
    const panel = await screen.findByRole('dialog');
    fireEvent.click(
      await within(panel).findByRole('button', { name: 'Gửi mail đặt lại mật khẩu' }),
    );

    const dialog = (await screen.findAllByRole('dialog')).at(-1);
    if (dialog === undefined) throw new Error('dialog missing');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi mail' }));

    expect(
      await screen.findByText(/Nếu tài khoản đủ điều kiện, mail sẽ được gửi/),
    ).toBeInTheDocument();
    expect(calls.filter((call) => call.path.endsWith('/password-reset'))).toHaveLength(1);
  });

  it('offers no actions on a deleted account', async () => {
    mockApi([makeWireUser({ deletedAt: '2026-10-20T03:00:00.000Z' })]);
    renderPage(`/admin/users?user=${USER_A}`);
    const panel = await screen.findByRole('dialog');

    expect(await within(panel).findByText(/đã bị xoá, không thể thao tác/)).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: 'Vô hiệu hoá' })).not.toBeInTheDocument();
  });
});
