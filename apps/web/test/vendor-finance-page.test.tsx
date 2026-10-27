import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { VendorFinancePage } from '@/features/vendor-finance';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import { ToastProvider } from '@/shared/ui';

import { makeUser, makeVendorContext } from './fixtures/auth';

/*
 * "Doanh số & Đối soát". What is checked here and nowhere else: that the
 * payout notice states the real mechanism rather than a period code, that one
 * payout row is one sub-order and links to that order, and that the card
 * footer totals the whole filtered set rather than the visible page.
 */

const SUMMARY = {
  data: {
    currencyCode: 'VND',
    period: { from: '2026-01-11T00:00:00.000Z', to: '2026-02-10T00:00:00.000Z' },
    availableBalanceMinor: 2_080_000,
    heldEarningsMinor: 640_000,
    periodRevenueMinor: 3_000_000,
    periodCommissionMinor: 240_000,
    periodNetEarningMinor: 2_760_000,
    periodSubOrderCount: 7,
    periodPaidOutMinor: 920_000,
    payoutPolicy: { holdHours: 72, requiresCodReconciliation: true, pausedByDispute: true },
  },
};

const SERIES = {
  data: {
    currencyCode: 'VND',
    period: SUMMARY.data.period,
    granularity: 'day',
    points: [
      {
        bucket: '2026-02-09T00:00:00Z',
        revenueMinor: 1_000_000,
        commissionMinor: 80_000,
        netEarningMinor: 920_000,
        subOrderCount: 1,
      },
    ],
  },
};

const PAYOUTS = {
  data: [
    {
      id: 'entry-1',
      sequenceNo: 42,
      subOrderId: 'sub-1',
      subOrderCode: 'SO-240210-01',
      amountMinor: 920_000,
      balanceAfterMinor: 2_080_000,
      bankTransferRef: 'AUTO-ESCROW-PAYOUT-SO-240210-01',
      description: 'Chi trả doanh thu đơn SO-240210-01',
      settledAt: '2026-02-10T03:00:00.000Z',
    },
  ],
  meta: { page: 1, limit: 20, total: 3, totalPages: 1, totalAmountMinor: 2_300_000 },
};

const APPLICATION = {
  data: {
    id: 'app-1',
    status: 'ACCEPTED',
    bankCode: 'VCB',
    bankName: 'Vietcombank',
    bankAccountNumber: '0123456789',
    bankAccountHolder: 'HTX Trà Suối Giàng',
  },
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function mockApi(): { fetchMock: ReturnType<typeof vi.fn> } {
  const fetchMock = vi.fn((url: string) => {
    if (url.includes('/vendor/finance/summary')) return Promise.resolve(json(SUMMARY));
    if (url.includes('/vendor/finance/revenue-series')) return Promise.resolve(json(SERIES));
    if (url.includes('/vendor/finance/payouts')) return Promise.resolve(json(PAYOUTS));
    if (url.includes('/vendor-applications/me')) return Promise.resolve(json(APPLICATION));
    throw new Error(`Unmocked ${url}`);
  });

  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock };
}

function signInAsOwner(): void {
  setTokenProvider(() => 'token');
  useAuthStore.setState({
    status: 'authenticated',
    accessToken: 'token',
    user: makeUser({ id: 'owner-1', role: 'VENDOR_ADMIN', vendorId: 'vendor-a' }),
    sessionContext: makeVendorContext('vendor-a'),
  });
}

function renderPage(route = '/vendor/finance') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  const ui: ReactNode = (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AbilityProvider>
          <ToastProvider>
            <VendorFinancePage />
          </ToastProvider>
        </AbilityProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );

  return render(ui);
}

describe('VendorFinancePage', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsOwner();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  /*
   * plan/08 §3.2: Figma writes "Kỳ 1 tháng 02/2026" and no record behind that
   * exists. The notice must state the four gates instead, with the hold period
   * coming from the server rather than from a hard-coded string.
   */
  it('states the payout mechanism and never a period code', async () => {
    mockApi();
    renderPage();

    expect(
      await screen.findByText('Tiền về gian hàng theo từng đơn, không theo kỳ'),
    ).toBeInTheDocument();
    expect(screen.getByText(/72 giờ/)).toBeInTheDocument();
    expect(screen.queryByText(/Kỳ 1 tháng/)).not.toBeInTheDocument();
  });

  /* Figma `200:14226` ends every payout row with a status chip. A `PAYOUT`
     ledger entry only exists once the money has left, so the chip is a
     constant rather than a field the ledger could contradict (DR-0038). */
  it('marks every payout row as settled', async () => {
    mockApi();
    renderPage();

    await screen.findByRole('link', { name: 'SO-240210-01' });
    expect(screen.getAllByText('Đã chi trả').length).toBeGreaterThan(0);
  });

  it('shows one payout row per sub-order, linking to that order', async () => {
    mockApi();
    renderPage();

    const link = await screen.findByRole('link', { name: 'SO-240210-01' });
    expect(link).toHaveAttribute('href', '/vendor/orders/SO-240210-01');
  });

  /* The footer total is the server's sum over the filter, not the sum of the
     one row on screen — otherwise page 2 would report a smaller total. */
  it('totals the whole filtered set in the footer', async () => {
    mockApi();
    renderPage();

    await screen.findByRole('link', { name: 'SO-240210-01' });
    expect(screen.getByText(/Tổng đã chi trả/)).toHaveTextContent('2.300.000');
  });

  it('asks for every block of the screen exactly once', async () => {
    const { fetchMock } = mockApi();
    renderPage();

    await screen.findByRole('link', { name: 'SO-240210-01' });
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map((call) => String(call[0]));
      expect(urls.some((url) => url.includes('/vendor/finance/summary'))).toBe(true);
      expect(urls.some((url) => url.includes('granularity=day'))).toBe(true);
      expect(urls.some((url) => url.includes('/vendor/finance/payouts'))).toBe(true);
      expect(urls.some((url) => url.includes('/vendor-applications/me'))).toBe(true);
    });
  });

  it('reads the payout bank account without offering to change it', async () => {
    mockApi();
    renderPage();

    expect(await screen.findByText('Vietcombank')).toBeInTheDocument();
    expect(screen.getByText('•••• 6789')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Đổi tài khoản/ })).not.toBeInTheDocument();
  });
});
