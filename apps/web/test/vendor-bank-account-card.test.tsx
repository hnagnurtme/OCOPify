import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/entities/session';
import { BankAccountCard } from '@/features/vendor-ops/components/bank-account-card';
import { resetHttpClientForTests } from '@/lib/http/client';

import { makeVendorContext } from './fixtures/auth';
import {
  VENDOR_ID,
  json,
  jsonBody,
  problemJson,
  renderWithProviders,
  signInAsVendorOwner,
} from './vendor-catalog-fixtures';

/*
 * DR-0053: the card is one query and three states. What is worth a test is
 * what the user could be hurt by — a non-owner getting the form, the profile
 * form being submitted by Enter, a wrong code not being shown, and the full
 * account number appearing anywhere.
 */

const ACTIVE = {
  bankCode: 'VCB',
  bankName: 'Vietcombank',
  bankShortName: 'VCB',
  accountNumberMasked: '••••6789',
  accountHolder: 'HTX TRA SUOI GIANG',
  activatedAt: '2026-10-01T00:00:00.000Z',
};

const PENDING = {
  bankCode: 'TCB',
  bankName: 'Techcombank',
  bankShortName: 'TCB',
  accountNumberMasked: '••••3333',
  accountHolder: 'HTX TRA SUOI GIANG',
  expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
  otpExpiresAt: new Date(Date.now() + 300_000).toISOString(),
  resendAvailableAt: new Date(Date.now() + 60_000).toISOString(),
  deliveryHint: 'tr*****@gmail.com',
};

const BANKS = [
  { code: 'VCB', name: 'Vietcombank', shortName: 'VCB' },
  { code: 'TCB', name: 'Techcombank', shortName: 'TCB' },
];

interface Backend {
  active: typeof ACTIVE | null;
  pending: typeof PENDING | null;
  requests: { method: string; url: string; body: Record<string, unknown> }[];
  /** Makes the next verification fail with this message. */
  verifyError: string | null;
}

function stubBackend(initial: Partial<Backend> = {}): Backend {
  const backend: Backend = {
    active: ACTIVE,
    pending: null,
    requests: [],
    verifyError: null,
    ...initial,
  };

  vi.stubGlobal(
    'fetch',
    vi.fn((input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const method = init?.method ?? 'GET';
      backend.requests.push({ method, url, body: jsonBody(init) });

      if (url.includes('/api/v1/banks')) return Promise.resolve(json({ data: BANKS }));
      if (url.endsWith('/change-request/verification')) {
        if (backend.verifyError !== null) {
          return Promise.resolve(problemJson(400, backend.verifyError));
        }
        backend.active = { ...ACTIVE, bankCode: 'TCB', accountNumberMasked: '••••3333' };
        backend.pending = null;
        return Promise.resolve(json({ data: { active: backend.active } }));
      }
      if (url.endsWith('/change-request') && method === 'POST') {
        backend.pending = PENDING;
        return Promise.resolve(json({ data: PENDING }, 201));
      }
      if (url.endsWith('/change-request') && method === 'DELETE') {
        backend.pending = null;
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      return Promise.resolve(json({ data: { active: backend.active, pending: backend.pending } }));
    }),
  );

  return backend;
}

function signInAs(role: 'OWNER' | 'STAFF'): void {
  signInAsVendorOwner();
  if (role === 'OWNER') return;
  useAuthStore.setState({
    sessionContext: {
      ...makeVendorContext(VENDOR_ID),
      activeVendorRole: 'STAFF',
      memberships: [{ vendorId: VENDOR_ID, role: 'STAFF', status: 'ACTIVE' }],
    },
  });
}

describe('BankAccountCard', () => {
  beforeEach(() => {
    resetHttpClientForTests();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows the masked account and a change button to an owner', async () => {
    signInAs('OWNER');
    stubBackend();
    renderWithProviders(<BankAccountCard />);

    expect(await screen.findByText('••••6789')).toBeInTheDocument();
    expect(screen.getByText('Vietcombank')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thay đổi' })).toBeInTheDocument();
  });

  it('hides the form from a member who is not the owner', async () => {
    signInAs('STAFF');
    stubBackend();
    renderWithProviders(<BankAccountCard />);

    expect(await screen.findByText('••••6789')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Thay đổi' })).toBeNull();
    expect(screen.getByText('Chỉ chủ gian hàng mới đổi được tài khoản nhận tiền.')).toBeVisible();
  });

  it('refuses an account number that is not 6 to 19 digits without calling the server', async () => {
    signInAs('OWNER');
    const backend = stubBackend();
    renderWithProviders(<BankAccountCard />);

    fireEvent.click(await screen.findByRole('button', { name: 'Thay đổi' }));
    fireEvent.change(await screen.findByLabelText(/Số tài khoản/), { target: { value: '12ab' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi mã OTP' }));

    expect(await screen.findByText('Số tài khoản gồm 6 đến 19 chữ số')).toBeInTheDocument();
    expect(backend.requests.some((r) => r.method === 'POST')).toBe(false);
  });

  it('requests a change, shows the OTP panel, rejects a wrong code and then completes', async () => {
    signInAs('OWNER');
    const backend = stubBackend();
    renderWithProviders(<BankAccountCard />);

    fireEvent.click(await screen.findByRole('button', { name: 'Thay đổi' }));
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Techcombank' })).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/Ngân hàng/), { target: { value: 'TCB' } });
    fireEvent.change(screen.getByLabelText(/Số tài khoản/), {
      target: { value: '1903 3333 3333' },
    });
    fireEvent.change(screen.getByLabelText(/Tên chủ tài khoản/), {
      target: { value: 'htx tra suoi giang' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi mã OTP' }));

    expect(await screen.findByText('Đang chờ xác thực OTP')).toBeInTheDocument();
    const post = backend.requests.find((r) => r.method === 'POST');
    expect(post?.body).toEqual({
      bankCode: 'TCB',
      accountNumber: '190333333333',
      accountHolder: 'htx tra suoi giang',
    });
    expect(screen.getByText(/tr\*\*\*\*\*@gmail\.com/)).toBeInTheDocument();
    // The old account stays on screen as the one in use, the new one is masked.
    expect(screen.getByText('••••6789')).toBeInTheDocument();
    expect(screen.getByText('••••3333')).toBeInTheDocument();
    // The resend is locked inside the 60-second window.
    expect(screen.getByRole('button', { name: /Gửi lại mã \(\d+s\)/ })).toBeDisabled();

    backend.verifyError = 'Mã OTP không đúng hoặc đã hết hạn';
    fireEvent.change(screen.getByLabelText('1/6'), { target: { value: '000000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác thực & cập nhật' }));
    expect(await screen.findByText('Mã OTP không đúng hoặc đã hết hạn')).toBeInTheDocument();
    expect(screen.getByText('Đang chờ xác thực OTP')).toBeInTheDocument();

    backend.verifyError = null;
    fireEvent.change(screen.getByLabelText('1/6'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác thực & cập nhật' }));

    await waitFor(() => {
      expect(screen.queryByText('Đang chờ xác thực OTP')).toBeNull();
    });
    expect(screen.getByText('••••3333')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thay đổi' })).toBeInTheDocument();
    const verification = [...backend.requests]
      .reverse()
      .find((r) => r.url.endsWith('/verification'));
    expect(verification?.body).toEqual({ otp: '123456' });
  });

  it('cancels a pending change and goes back to the idle state', async () => {
    signInAs('OWNER');
    const backend = stubBackend({ pending: PENDING });
    renderWithProviders(<BankAccountCard />);

    expect(await screen.findByText('Đang chờ xác thực OTP')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy thay đổi' }));

    await waitFor(() => {
      expect(screen.queryByText('Đang chờ xác thực OTP')).toBeNull();
    });
    expect(backend.requests.some((r) => r.method === 'DELETE')).toBe(true);
    expect(screen.getByRole('button', { name: 'Thay đổi' })).toBeInTheDocument();
  });

  it('does not let Enter in a field reach an enclosing form', async () => {
    signInAs('OWNER');
    stubBackend();
    const onSubmit = vi.fn((event: Event) => {
      event.preventDefault();
    });
    renderWithProviders(
      <form
        onSubmit={(event) => {
          onSubmit(event.nativeEvent);
        }}
      >
        <BankAccountCard />
      </form>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Thay đổi' }));
    const field = await screen.findByLabelText(/Số tài khoản/);
    const notPrevented = fireEvent.keyDown(field, { key: 'Enter' });

    expect(notPrevented).toBe(false);
  });
});
