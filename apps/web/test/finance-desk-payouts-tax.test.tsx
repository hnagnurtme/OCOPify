import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { FinancePayoutsPage, FinanceReconciliationPage, FinanceTaxPage } from '@/features/finance';
import { quarterOf, recentQuarters } from '@/features/finance/model';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import i18n from '@/lib/i18n';
import { ToastProvider } from '@/shared/ui';

import { makeSessionContext, makeUser } from './fixtures/auth';

/*
 * Lane finance, Pha 4 (plan/10 §3 steps 4c, 4d, 4e; DR-0045 §5–§8): the payout
 * periods with single and bulk approval, shipping differences, and the tax
 * report whose XML export stays disabled (Q54).
 */

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function pageOf<T>(rows: readonly T[]) {
  return {
    data: rows,
    meta: { page: 1, limit: 20, total: rows.length, totalPages: rows.length === 0 ? 0 : 1 },
  };
}

const BATCH = {
  id: 'b1',
  batchCode: 'KCT-20261031-3F9A',
  periodStart: '2026-10-01',
  periodEnd: '2026-10-31',
  status: 'PENDING_APPROVAL',
  itemCount: 2,
  totalNetMinor: 380_500_000,
  paidNetMinor: 0,
  pendingItemCount: 2,
  currencyCode: 'VND',
  lockedAt: '2026-11-01T02:00:00.000Z',
  approvedAt: null,
  paidAt: null,
  note: null,
  createdAt: '2026-11-01T01:00:00.000Z',
};

function item(id: string, vendor: string, net: number, complete = true) {
  return {
    id,
    vendor: { id: `v-${id}`, name: vendor },
    status: 'PENDING',
    orderCount: 3,
    grossAmountMinor: net + 8_000,
    commissionAmountMinor: 8_000,
    deductionAmountMinor: 0,
    netAmountMinor: net,
    beneficiary: {
      bankCode: complete ? 'ICB' : null,
      bankName: complete ? 'Vietinbank' : null,
      accountNumberMasked: complete ? '••••3344' : null,
      accountHolder: complete ? 'HTX' : null,
      isComplete: complete,
    },
    paymentOrderCode: null,
    approvedAt: null,
    paidAt: null,
    note: null,
  };
}

const ITEMS = [item('i1', 'HTX Mộc Châu', 200_000_000), item('i2', 'HTX Suối Giàng', 180_500_000)];

const TAX_ROWS = [
  {
    vendorId: 'v1',
    vendorName: 'Hộ Bà Tư',
    entityType: 'HOUSEHOLD_BUSINESS',
    taxId: '001234567890',
    address: '1 Lê Lợi, Huế',
    revenueMinor: 2_000_000,
    orderCount: 4,
    commissionMinor: 160_000,
    vatWithheldMinor: 20_000,
    pitWithheldMinor: 10_000,
    openIssueCount: 1,
    openErrorCount: 1,
  },
];

const RECONCILIATION = {
  id: 'r1',
  reconciliationCode: 'DS-GHTK-1',
  carrierCode: 'GHTK',
  totalShipmentsCount: 3,
  totalCodCollectedMinor: 900_000,
  totalShippingFeeDeductedMinor: 90_000,
  netExpectedPayoutMinor: 810_000,
  status: 'MATCHED',
  bankTransferReference: null,
  settledAt: null,
};

function mockApi(options: { missingAccount?: boolean } = {}) {
  const items =
    options.missingAccount === true ? [ITEMS[0], item('i2', 'HTX Thiếu TK', 1, false)] : ITEMS;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    await Promise.resolve();
    const path = new URL(url, 'http://localhost').pathname;

    if (path.endsWith('/logistics/reconciliations/r1/settle')) {
      return json({ data: { ...RECONCILIATION, status: 'SETTLED' } });
    }
    if (path.endsWith('/logistics/reconciliations/generate')) {
      return json({ data: RECONCILIATION });
    }
    if (path.endsWith('/logistics/reconciliations')) return json({ data: [RECONCILIATION] });
    if (path.endsWith('/finance/payout-batches/b1/approval')) {
      return json({ data: { batch: { ...BATCH, status: 'PAID' }, items } });
    }
    if (path.endsWith('/finance/payout-batches/b1')) {
      return json({ data: { batch: BATCH, items } });
    }
    if (path.endsWith('/finance/payout-batches')) {
      return json(pageOf([BATCH]));
    }
    if (path.endsWith('/finance/shipping-adjustments')) {
      return json(
        pageOf([
          {
            id: 'a1',
            shipmentId: 'sh1',
            trackingCode: 'VN-ADJ-1',
            carrierCode: 'MOCK',
            subOrderCode: 'SO-1',
            vendor: { id: 'v1', name: 'HTX Mộc Châu' },
            declared: {
              weightGrams: 500,
              lengthMm: null,
              widthMm: null,
              heightMm: null,
              feeMinor: 20_000,
            },
            actual: {
              weightGrams: 1_200,
              lengthMm: null,
              widthMm: null,
              heightMm: null,
              feeMinor: 32_000,
            },
            adjustmentMinor: 12_000,
            status: 'PENDING',
            disputeNote: null,
            resolvedAt: null,
            createdAt: '2026-11-02T00:00:00.000Z',
          },
        ]),
      );
    }
    if (path.endsWith('/finance/tax-reports/summary')) {
      return json({
        data: {
          quarter: '2026-Q4',
          totals: {
            vendorCount: 1,
            revenueMinor: 2_000_000,
            vatWithheldMinor: 20_000,
            pitWithheldMinor: 10_000,
            vendorsWithErrors: 1,
          },
          rates: { vatBps: 100, pitBps: 50 },
        },
      });
    }
    if (path.endsWith('/finance/tax-reports')) return json(pageOf(TAX_ROWS));
    if (path.endsWith('/finance/tax-validation-issues')) return json(pageOf([]));
    if (path.endsWith('/finance/tax-exports') && init?.method === 'POST') {
      return json({
        data: {
          fileName: 'ke-khai-thue-2026-Q4.xlsx',
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          contentBase64: 'UEsFBgAAAAAAAAAAAAAAAAAAAAAAAA==',
          rowCount: 1,
        },
      });
    }
    throw new Error(`Unmocked ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock };
}

function renderAt(page: ReactElement, route: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AbilityProvider>
          <ToastProvider>{page}</ToastProvider>
        </AbilityProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function bodyOf(fetchMock: ReturnType<typeof vi.fn>, fragment: string): unknown {
  const call = fetchMock.mock.calls.find(([url]) => String(url).includes(fragment));
  const body = (call?.[1] as RequestInit | undefined)?.body;
  return typeof body === 'string' ? JSON.parse(body) : undefined;
}

beforeEach(async () => {
  resetHttpClientForTests();
  await i18n.changeLanguage('vi');
  setTokenProvider(() => 'token');
  useAuthStore.setState({
    status: 'authenticated',
    accessToken: 'token',
    user: makeUser({ id: 'finance-1', role: 'PLATFORM_ADMIN' }),
    sessionContext: makeSessionContext({ platformDesk: 'FINANCE' }),
  });
  // jsdom has no object URLs nor navigation; the export saves its file through both.
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  Object.defineProperty(URL, 'createObjectURL', {
    value: vi.fn(() => 'blob:x'),
    configurable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('quarter helpers', () => {
  it('reads the quarter in Vietnam time and lists the recent ones', () => {
    expect(quarterOf(new Date('2026-12-31T18:00:00.000Z'))).toBe('2027-Q1');
    expect(recentQuarters(new Date('2026-02-01T00:00:00.000Z'), 3)).toEqual([
      '2026-Q1',
      '2025-Q4',
      '2025-Q3',
    ]);
  });
});

describe('FinancePayoutsPage', () => {
  it('lists payout periods with their status', async () => {
    mockApi();
    renderAt(<FinancePayoutsPage />, '/finance/payouts');
    expect(await screen.findByText('KCT-20261031-3F9A')).toBeInTheDocument();
    // The chip on the row, and the same word in the status filter.
    expect(screen.getAllByText('Chờ duyệt chi').length).toBeGreaterThan(1);
    expect(screen.getByRole('button', { name: 'Lập kỳ chi trả' })).toBeInTheDocument();
  });

  it('approves every open line in bulk with "Xác nhận & Chuyển tiền"', async () => {
    const { fetchMock } = mockApi();
    renderAt(<FinancePayoutsPage />, '/finance/payouts?batch=b1');

    expect(await screen.findByText('HTX Mộc Châu')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Duyệt chi hàng loạt' }));

    const dialog = await screen.findByRole('dialog', { name: 'Xác nhận Giải ngân Hàng loạt' });
    expect(within(dialog).getByText('2 Đối tác')).toBeInTheDocument();
    expect(within(dialog).getByText(/380\.500\.000/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận & Chuyển tiền' }));

    await waitFor(() => {
      expect(bodyOf(fetchMock, '/approval')).toEqual({
        itemIds: ['i1', 'i2'],
        decision: 'APPROVE',
      });
    });
  });

  it('approves only the ticked line, one by one ("đơn lẻ")', async () => {
    const { fetchMock } = mockApi();
    renderAt(<FinancePayoutsPage />, '/finance/payouts?batch=b1');

    fireEvent.click(await screen.findByRole('checkbox', { name: 'Chọn HTX Suối Giàng' }));
    fireEvent.click(screen.getByRole('button', { name: 'Duyệt chi 1 dòng đã chọn' }));
    const dialog = await screen.findByRole('dialog', { name: 'Xác nhận Giải ngân' });
    expect(within(dialog).getByText('Vietinbank (TK: ••••3344)')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận & Chuyển tiền' }));

    await waitFor(() => {
      expect(bodyOf(fetchMock, '/approval')).toEqual({ itemIds: ['i2'], decision: 'APPROVE' });
    });
  });

  it('will not pay a line without a beneficiary account', async () => {
    mockApi({ missingAccount: true });
    renderAt(<FinancePayoutsPage />, '/finance/payouts?batch=b1');

    fireEvent.click(await screen.findByRole('button', { name: 'Duyệt chi hàng loạt' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/chưa có tài khoản thụ hưởng/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Xác nhận & Chuyển tiền' })).toBeDisabled();
  });

  it('shows shipping differences with deduct, dispute and waive', async () => {
    mockApi();
    renderAt(<FinancePayoutsPage />, '/finance/payouts?tab=shipping');
    expect(await screen.findByText('VN-ADJ-1')).toBeInTheDocument();
    expect(screen.getByText('+12.000')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Khấu trừ' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Khiếu nại' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Miễn trừ' })).toBeInTheDocument();
  });
});

describe('FinanceReconciliationPage', () => {
  it('settles a statement for the expected amount with the typed reference', async () => {
    const { fetchMock } = mockApi();
    renderAt(<FinanceReconciliationPage />, '/finance/reconciliation');

    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận tất toán' }));
    const dialog = within(screen.getByRole('dialog'));
    const confirm = dialog.getByRole('button', { name: 'Xác nhận' });
    expect(confirm).toBeDisabled();

    fireEvent.change(dialog.getByRole('textbox'), { target: { value: 'VIB-FT-001' } });
    fireEvent.click(confirm);

    await waitFor(() => {
      expect(bodyOf(fetchMock, '/reconciliations/r1/settle')).toEqual({
        actualReceivedAmountMinor: 810_000,
        bankTransferReference: 'VIB-FT-001',
      });
    });
  });

  it('creates a statement for the carrier', async () => {
    const { fetchMock } = mockApi();
    renderAt(<FinanceReconciliationPage />, '/finance/reconciliation');

    fireEvent.click(await screen.findByRole('button', { name: 'Tạo bảng kê' }));
    expect(await screen.findByText(/Đã lập bảng kê DS-GHTK-1/)).toBeInTheDocument();
    expect(bodyOf(fetchMock, '/reconciliations/generate')).toEqual({ carrierCode: 'GHTK' });
  });
});

describe('FinanceTaxPage', () => {
  it('lists partners with withholding and data status', async () => {
    mockApi();
    renderAt(<FinanceTaxPage />, '/finance/tax?quarter=2026-Q4');
    expect(await screen.findByText('Hộ Bà Tư')).toBeInTheDocument();
    expect(screen.getByText('Hộ kinh doanh')).toBeInTheDocument();
    expect(screen.getByText('1 vấn đề')).toBeInTheDocument();
  });

  it('exports Excel only: the XML choice is drawn but disabled (Q54)', async () => {
    const { fetchMock } = mockApi();
    renderAt(<FinanceTaxPage />, '/finance/tax?quarter=2026-Q4');

    fireEvent.click(await screen.findByRole('button', { name: 'Xuất báo cáo thuế' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('XML (HTKK)')).toBeDisabled();
    expect(within(dialog).getByLabelText('Excel (.xlsx)')).toBeChecked();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xuất tệp' }));

    await waitFor(() => {
      expect(bodyOf(fetchMock, '/finance/tax-exports')).toEqual({
        quarter: '2026-Q4',
        format: 'EXCEL',
      });
    });
  });
});
