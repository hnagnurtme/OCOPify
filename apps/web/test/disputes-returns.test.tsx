import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DisputeReturnDetailPage, DisputeReturnsPage } from '@/features/disputes';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import i18n from '@/lib/i18n';
import { ToastProvider } from '@/shared/ui';

/*
 * "Thẩm định chuyển hoàn" (Figma 395:17071, DR-0046 §6). Checked here: the
 * parcel table alone with the declared reason, each row leading to the parcel's
 * own page, there the courier call log and customer report, the fee sum, the two verdict buttons and the
 * body they send, and an assessed parcel shown without buttons.
 */

const PENDING = {
  id: '3a8a7d2b-4f4d-4b5d-8cad-9e4c6f2a5d43',
  status: 'PENDING',
  shipment: {
    id: 'ship-1',
    trackingCode: 'VNPOST-8812A',
    carrierCode: 'VNPOST',
    shippingStatus: 'RETURNED',
  },
  subOrder: { id: 'sub-1', code: 'SUB-1029' },
  orderCode: 'ORD-1',
  vendor: { id: 'v-1', name: 'HTX Mộc Châu' },
  customer: { id: 'c-1', fullName: 'Nguyễn Văn A' },
  declaredReason: 'Khách từ chối nhận',
  deliveryAttempts: 3,
  outboundFeeMinor: 35_000,
  returnFeeMinor: 30_000,
  disputedFeeMinor: 65_000,
  isCod: false,
  customerChargeMinor: null,
  carrierCompensationMinor: null,
  currencyCode: 'VND',
  note: null,
  assessedAt: null,
  createdAt: '2026-11-05T03:00:00.000Z',
  calls: [
    {
      id: 'call-2',
      calledAt: '2026-10-13T07:05:00.000Z',
      outcome: 'NO_ANSWER',
      durationSeconds: 0,
      note: null,
      source: 'MOCK_CARRIER',
    },
    {
      id: 'call-1',
      calledAt: '2026-10-12T09:30:00.000Z',
      outcome: 'ANSWERED',
      durationSeconds: 12,
      note: 'Khách bảo đi vắng mai giao lại.',
      source: 'MOCK_CARRIER',
    },
  ],
  customerReports: [
    { body: 'Tôi ở nhà cả ngày Chủ nhật đợi nhận hàng', createdAt: '2026-10-13T10:00:00.000Z' },
  ],
};

const ASSESSED = {
  ...PENDING,
  id: '4b9b8e3c-5a5e-4c6e-9dbe-af5d7a3b6e54',
  status: 'CARRIER_FAULT',
  carrierCompensationMinor: 65_000,
  assessedAt: '2026-11-05T05:00:00.000Z',
};

const RULED = { ...PENDING, status: 'CUSTOMER_FAULT', customerChargeMinor: 65_000 };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function mockApi(pending: object = PENDING) {
  let isRuled = false;
  const fetchMock = vi.fn((url: string, init?: RequestInit): Promise<Response> => {
    const method = (init?.method ?? 'GET').toUpperCase();
    const parcelId = /\/disputes\/returns\/([0-9a-z-]+)$/.exec(url)?.[1];
    if (method === 'GET' && parcelId !== undefined) {
      if (parcelId === ASSESSED.id) return Promise.resolve(json({ data: ASSESSED }));
      if (parcelId !== PENDING.id) {
        return Promise.resolve(
          json({ status: 404, title: 'Not found', code: 'NOT_FOUND', detail: 'x' }, 404),
        );
      }
      return Promise.resolve(json({ data: isRuled ? RULED : pending }));
    }
    if (method === 'GET' && url.includes('/disputes/returns')) {
      const rows = url.includes('status=CARRIER_FAULT') ? [ASSESSED] : [pending];
      return Promise.resolve(
        json({ data: rows, meta: { page: 1, limit: 20, total: rows.length, totalPages: 1 } }),
      );
    }
    if (method === 'POST' && url.includes('/assessment')) {
      isRuled = true;
      return Promise.resolve(json({ data: RULED }));
    }
    throw new Error(`Unmocked ${method} ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const PARCEL_ROUTE = `/disputes/returns/${PENDING.id}`;

function renderPage(route = '/disputes/returns') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <ToastProvider>
          <Routes>
            <Route path="/disputes/returns" element={<DisputeReturnsPage />} />
            <Route path="/disputes/returns/:parcelId" element={<DisputeReturnDetailPage />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('DisputeReturnsPage', () => {
  beforeEach(async () => {
    resetHttpClientForTests();
    await i18n.changeLanguage('vi');
    setTokenProvider(() => 'token');
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('lists parcels alone, without the call log or the verdict', async () => {
    const fetchMock = mockApi();
    renderPage();

    expect(await screen.findByRole('link', { name: 'VNPOST-8812A' })).toHaveAttribute(
      'href',
      PARCEL_ROUTE,
    );
    expect(screen.getByText('Khách từ chối nhận (Đã giao 3 lần)')).toBeInTheDocument();
    expect(screen.getAllByText('Chờ thẩm định').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Minh chứng')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lỗi do khách hàng' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('opens a parcel on its own page and goes back to the same filtered list', async () => {
    mockApi();
    renderPage('/disputes/returns?status=CARRIER_FAULT');

    fireEvent.click(await screen.findByRole('link', { name: 'Xem chi tiết vận đơn VNPOST-8812A' }));
    expect(await screen.findByText('ĐVVC đền bù 65.000 VND chi phí RTO.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Về danh sách chuyển hoàn' })).toHaveAttribute(
      'href',
      '/disputes/returns?status=CARRIER_FAULT',
    );
  });

  it('follows an old one-page link to the parcel', async () => {
    mockApi();
    renderPage(`/disputes/returns?parcel=${PENDING.id}`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Chuyển hoàn VNPOST-8812A' }),
    ).toBeInTheDocument();
  });

  it('says so when the parcel does not exist', async () => {
    mockApi();
    renderPage('/disputes/returns/00000000-0000-4000-8000-000000000000');
    expect(await screen.findByText('Không tìm thấy bưu kiện này.')).toBeInTheDocument();
  });

  it('shows the call log, the customer report and the fees of a parcel', async () => {
    mockApi();
    renderPage(PARCEL_ROUTE);

    expect(await screen.findByText('2 Cuộc gọi')).toBeInTheDocument();
    expect(screen.getByText(/Đơn SUB-1029 · Nguyễn Văn A · HTX Mộc Châu/)).toBeInTheDocument();
    expect(screen.getByText('Cuộc gọi 2: Máy bận / Không nghe máy')).toBeInTheDocument();
    expect(screen.getByText('Cuộc gọi 1: Có bắt máy')).toBeInTheDocument();
    expect(screen.getByText('Ghi chú bưu tá: Khách bảo đi vắng mai giao lại.')).toBeInTheDocument();
    expect(screen.getByText('“Tôi ở nhà cả ngày Chủ nhật đợi nhận hàng”')).toBeInTheDocument();
    expect(screen.getByText('65.000 VND')).toBeInTheDocument();
  });

  it('sends the customer-fault verdict and confirms it', async () => {
    const fetchMock = mockApi();
    renderPage(PARCEL_ROUTE);

    fireEvent.click(await screen.findByRole('button', { name: 'Lỗi do khách hàng' }));
    expect(
      await screen.findByText(/Vận đơn VNPOST-8812A, khách Nguyễn Văn A\. Khấu trừ 65\.000 VND/),
    ).toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: 'Xác nhận phán quyết' });
    fireEvent.click(confirm);
    fireEvent.click(confirm);

    await waitFor(() => {
      expect(fetchMock.mock.calls.filter(([url]) => url.includes('/assessment'))).toHaveLength(1);
    });
    const [url, init] =
      fetchMock.mock.calls.find(([calledUrl]) => calledUrl.includes('/assessment')) ?? [];
    expect(url).toContain(`/disputes/returns/${PENDING.id}/assessment`);
    expect(JSON.parse(typeof init?.body === 'string' ? init.body : '')).toEqual({
      verdict: 'CUSTOMER_FAULT',
    });
    expect(
      await within(document.body).findByText('Đã ghi lỗi khách hàng cho vận đơn VNPOST-8812A.'),
    ).toBeInTheDocument();
    // The officer stays on the parcel, now showing its outcome.
    expect(await screen.findByText('Khách chịu 65.000 VND cước hai chiều.')).toBeInTheDocument();
  });

  it('sends nothing when the verdict is cancelled', async () => {
    const fetchMock = mockApi();
    renderPage(PARCEL_ROUTE);

    fireEvent.click(await screen.findByRole('button', { name: 'Lỗi do bưu tá' }));
    expect(await screen.findByText('Phán quyết lỗi do bưu tá?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy bỏ' }));

    expect(screen.queryByRole('button', { name: 'Xác nhận phán quyết' })).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([url]) => url.includes('/assessment'))).toHaveLength(0);
  });

  it('names the courier verdict plainly and explains a prepaid parcel as a refund', async () => {
    mockApi();
    renderPage(PARCEL_ROUTE);

    expect(await screen.findByRole('button', { name: 'Lỗi do bưu tá' })).toBeInTheDocument();
    expect(
      screen.getByText('Khấu trừ 65.000 VND cước 2 chiều từ tiền hoàn của Khách. HTX vô can.'),
    ).toBeInTheDocument();
  });

  it('promises no refund on a COD parcel, whose fee the platform bears', async () => {
    mockApi({ ...PENDING, isCod: true });
    renderPage(PARCEL_ROUTE);

    expect(
      await screen.findByText(
        'Đơn COD chưa thu tiền. Sàn chịu 65.000 VND cước 2 chiều. HTX vô can.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Khấu trừ/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Hoàn 100%/)).not.toBeInTheDocument();
  });

  it('says the platform paid once a COD parcel is ruled customer fault', async () => {
    mockApi({ ...PENDING, isCod: true, status: 'CUSTOMER_FAULT', customerChargeMinor: 0 });
    renderPage(PARCEL_ROUTE);

    expect(
      await screen.findByText('Đơn COD: sàn chịu 65.000 VND cước hai chiều.'),
    ).toBeInTheDocument();
  });

  it('shows an assessed parcel without verdict buttons', async () => {
    mockApi();
    renderPage(`/disputes/returns/${ASSESSED.id}`);

    expect(await screen.findByText('ĐVVC đền bù 65.000 VND chi phí RTO.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lỗi do khách hàng' })).not.toBeInTheDocument();
  });
});
