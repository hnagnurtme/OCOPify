import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DisputeCaseDetailPage, DisputeCasesPage } from '@/features/disputes';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import i18n from '@/lib/i18n';
import { ToastProvider } from '@/shared/ui';

/*
 * "Giải quyết tranh chấp" (DR-0046 §6). Checked here: the queue table alone on
 * the list page, each row leading to the case's own page, evidence with its kind or its empty state,
 * the evaluator box (150k, quota, near-expiry, auto-refund time), all three
 * buttons open on a pending case, the rejection reason required before
 * anything is sent, the decision body, and the status filter showing a
 * decided case read-only.
 */

const ASSESSMENT = {
  smallClaimThresholdMinor: 150_000,
  isSmallClaim: true,
  quotaUsed: 1,
  quotaLimit: 2,
  quotaWindowMonths: 12,
  isQuotaExceeded: false,
  isNearExpiryException: false,
  isFastTrack: true,
  autoResolveAt: '2026-11-05T05:00:00.000Z',
};

const BASE_CASE = {
  status: 'PENDING',
  currencyCode: 'VND',
  approvedAmountMinor: null,
  createdAt: '2026-11-05T03:00:00.000Z',
  decidedAt: null,
  decidedByActor: null,
  decisionNote: null,
  returnShipment: null,
  orderCode: 'ORD-1',
};

const SMALL = {
  ...BASE_CASE,
  id: '0d5d4a9e-1c1a-4e2a-9f7a-6b1f3c9d2a10',
  disputeCode: 'DSP-SUB-1029-1234',
  reasonCode: 'DAMAGED',
  claimedAmountMinor: 120_000,
  isReturnRequired: false,
  refund: {
    id: 'r-1',
    code: 'RFD-SO-1-1234',
    status: 'PROCESSING',
    destinationType: 'BANK_ACCOUNT',
  },
  customerNote: 'Hộp mận vừa nhận đã bị bục nát',
  assessment: ASSESSMENT,
  subOrder: { id: 'sub-1', code: 'SUB-1029', status: 'DISPUTED', escrowStatus: 'FROZEN' },
  customer: { id: 'c-1', fullName: 'Nguyễn Văn A' },
  vendor: { id: 'v-1', name: 'HTX Mộc Châu' },
  evidence: [
    { type: 'IMAGE', url: 'https://cdn.test/label.jpg', kind: 'EXPIRY_LABEL', source: 'DISPUTE' },
  ],
};

const LARGE = {
  ...BASE_CASE,
  id: '1e6e5b0f-2d2b-4f3b-8a8b-7c2a4d0e3b21',
  disputeCode: 'DSP-SUB-2040-5678',
  reasonCode: 'NEAR_EXPIRY',
  claimedAmountMinor: 450_000,
  isReturnRequired: true,
  refund: {
    id: 'r-2',
    code: 'RFD-SO-2-5678',
    status: 'PROCESSING',
    destinationType: 'BANK_ACCOUNT',
  },
  customerNote: null,
  assessment: {
    ...ASSESSMENT,
    isSmallClaim: false,
    quotaUsed: 2,
    isQuotaExceeded: true,
    isNearExpiryException: true,
    isFastTrack: false,
    autoResolveAt: null,
  },
  subOrder: { id: 'sub-2', code: 'SUB-2040', status: 'DISPUTED', escrowStatus: 'FROZEN' },
  customer: { id: 'c-2', fullName: 'Trần Thị B' },
  vendor: { id: 'v-2', name: 'HTX Tam Đảo' },
  evidence: [],
};

const RETRIEVING = {
  ...SMALL,
  id: '2f7f6c1a-3e3c-4a4c-9b9c-8d3b5e1f4c32',
  status: 'RETRIEVING',
  approvedAmountMinor: 120_000,
  decidedAt: '2026-11-05T06:00:00.000Z',
  decidedByActor: 'USER',
  decisionNote: 'Thu hồi để kiểm tra',
  returnShipment: { id: 's-9', trackingCode: 'TH-VNPOST-1-1234', shippingStatus: 'READY_TO_PICK' },
};

const DECIDED = {
  status: 'APPROVED_NO_RETURN',
  approvedAmountMinor: 120_000,
  decidedAt: '2026-11-05T06:00:00.000Z',
  decidedByActor: 'USER',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function mockApi() {
  let decided = false;
  const fetchMock = vi.fn((url: string, init?: RequestInit): Promise<Response> => {
    const method = (init?.method ?? 'GET').toUpperCase();
    const caseId = /\/disputes\/cases\/([0-9a-z-]+)$/.exec(url)?.[1];
    if (method === 'GET' && caseId !== undefined) {
      const found = [SMALL, LARGE, RETRIEVING].find((row) => row.id === caseId);
      return Promise.resolve(
        found === undefined
          ? json({ status: 404, title: 'Not found', code: 'NOT_FOUND', detail: 'x' }, 404)
          : json({ data: decided && found === SMALL ? { ...SMALL, ...DECIDED } : found }),
      );
    }
    if (method === 'GET' && url.includes('/disputes/cases')) {
      const rows = url.includes('status=RETRIEVING') ? [RETRIEVING] : [SMALL, LARGE];
      return Promise.resolve(
        json({ data: rows, meta: { page: 1, limit: 20, total: rows.length, totalPages: 1 } }),
      );
    }
    if (method === 'POST' && url.includes('/decision')) {
      decided = true;
      return Promise.resolve(json({ data: { ...SMALL, ...DECIDED } }));
    }
    throw new Error(`Unmocked ${method} ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function decisionCalls(fetchMock: ReturnType<typeof mockApi>) {
  return fetchMock.mock.calls.filter(
    ([url, init]) => url.includes('/decision') && (init?.method ?? 'GET').toUpperCase() === 'POST',
  );
}

const CASE_ROUTE = `/disputes/cases/${SMALL.id}`;

function renderPage(route = '/disputes/cases') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <ToastProvider>
          <Routes>
            <Route path="/disputes/cases" element={<DisputeCasesPage />} />
            <Route path="/disputes/cases/:caseId" element={<DisputeCaseDetailPage />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('DisputeCasesPage', () => {
  beforeEach(async () => {
    resetHttpClientForTests();
    await i18n.changeLanguage('vi');
    setTokenProvider(() => 'token');
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('lists the queue alone, without evidence or verdict', async () => {
    const fetchMock = mockApi();
    renderPage();

    expect(await screen.findByRole('link', { name: 'SUB-1029' })).toHaveAttribute(
      'href',
      `/disputes/cases/${SMALL.id}`,
    );
    expect(screen.getByRole('link', { name: 'SUB-2040' })).toBeInTheDocument();
    expect(screen.getAllByText('Chờ phân xử').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('120.000')).toBeInTheDocument();
    expect(screen.getByText('Hàng bị dập, hư hỏng')).toBeInTheDocument();
    expect(screen.queryByText('Minh chứng')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Từ chối khiếu nại' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('opens a case on its own page and goes back to the same filtered list', async () => {
    mockApi();
    renderPage('/disputes/cases?status=RETRIEVING');

    fireEvent.click(await screen.findByRole('link', { name: 'Xem chi tiết đơn SUB-1029' }));
    expect(await screen.findByText('TH-VNPOST-1-1234 (READY_TO_PICK)')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Về danh sách khiếu nại' })).toHaveAttribute(
      'href',
      '/disputes/cases?status=RETRIEVING',
    );
  });

  it('shows the evidence, the note and the evaluator box of a case', async () => {
    mockApi();
    renderPage(CASE_ROUTE);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Khiếu nại đơn SUB-1029' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Nguyễn Văn A · HTX Mộc Châu/)).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: 'Ảnh minh chứng 1' })).toBeInTheDocument();
    expect(screen.getByText('Ảnh nhãn hạn dùng')).toBeInTheDocument();
    expect(screen.getByText('“Hộp mận vừa nhận đã bị bục nát”')).toBeInTheDocument();
    expect(screen.getByText('Đơn hàng giá trị nhỏ (≤ 150.000đ)')).toBeInTheDocument();
    expect(screen.getByText('Đã dùng 1/2 lượt hoàn tiền nhanh trong 12 tháng')).toBeInTheDocument();
    expect(screen.getByText(/Hệ thống sẽ tự động hoàn tiền lúc/)).toBeInTheDocument();
  });

  it('says so when the case does not exist', async () => {
    mockApi();
    renderPage('/disputes/cases/00000000-0000-4000-8000-000000000000');
    expect(await screen.findByText('Không tìm thấy khiếu nại này.')).toBeInTheDocument();
  });

  it('keeps all three verdicts open on a pending case', async () => {
    mockApi();
    renderPage(CASE_ROUTE);

    expect(
      await screen.findByRole('button', { name: 'Duyệt hoàn tiền và khách tự hủy hàng' }),
    ).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Duyệt và thu hồi hàng' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Từ chối khiếu nại' })).toBeEnabled();
  });

  it('shows the quota exceeded with the near-expiry exception, and empty evidence', async () => {
    mockApi();
    renderPage(`/disputes/cases?case=${LARGE.id}`);

    expect(await screen.findByText('Chưa có ảnh minh chứng')).toBeInTheDocument();
    expect(screen.getByText('Khách không để lại ghi chú.')).toBeInTheDocument();
    expect(screen.getByText('Đơn hàng vượt ngưỡng 150.000đ')).toBeInTheDocument();
    expect(
      screen.getByText('Hàng cận date: ngoại lệ, không tính hạn mức hoàn tiền nhanh.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Hệ thống sẽ tự động hoàn tiền lúc/)).not.toBeInTheDocument();
  });

  it('requires a reason before sending a rejection', async () => {
    const fetchMock = mockApi();
    renderPage(CASE_ROUTE);

    const reject = await screen.findByRole('button', { name: 'Từ chối khiếu nại' });
    fireEvent.click(reject);
    expect(await screen.findByText('Nhập lý do từ chối, ít nhất 5 ký tự.')).toBeInTheDocument();
    expect(decisionCalls(fetchMock)).toHaveLength(0);

    fireEvent.change(screen.getByLabelText('Lý do từ chối (Nếu có)'), {
      target: { value: 'Ảnh không cho thấy lỗi' },
    });
    fireEvent.click(reject);

    await waitFor(() => {
      expect(decisionCalls(fetchMock)).toHaveLength(1);
    });
    const [url, init] = decisionCalls(fetchMock)[0] ?? [];
    expect(url).toContain(`/disputes/cases/${SMALL.id}/decision`);
    expect(JSON.parse(typeof init?.body === 'string' ? init.body : '')).toEqual({
      decision: 'REJECT',
      notes: 'Ảnh không cho thấy lỗi',
    });
  });

  it('sends an approval with return and confirms it', async () => {
    const fetchMock = mockApi();
    renderPage(CASE_ROUTE);

    fireEvent.click(await screen.findByRole('button', { name: 'Duyệt và thu hồi hàng' }));
    expect(decisionCalls(fetchMock)).toHaveLength(0);
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận duyệt' }));

    await waitFor(() => {
      expect(decisionCalls(fetchMock)).toHaveLength(1);
    });
    const [, init] = decisionCalls(fetchMock)[0] ?? [];
    expect(JSON.parse(typeof init?.body === 'string' ? init.body : '')).toEqual({
      decision: 'APPROVE_WITH_RETURN',
    });
    expect(
      await within(document.body).findByText(
        'Đã duyệt hoàn tiền và tạo vận đơn thu hồi cho đơn SUB-1029.',
      ),
    ).toBeInTheDocument();
    // The officer stays on the case, now read-only.
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Từ chối khiếu nại' })).not.toBeInTheDocument();
    });
    expect(screen.getByText('Khiếu nại đơn SUB-1029')).toBeInTheDocument();
  });

  it('names the case before approving a refund, and sends nothing when cancelled', async () => {
    const fetchMock = mockApi();
    renderPage(CASE_ROUTE);

    const approve = await screen.findByRole('button', {
      name: 'Duyệt hoàn tiền và khách tự hủy hàng',
    });
    fireEvent.change(screen.getByLabelText('Số tiền duyệt hoàn (đ)'), {
      target: { value: '50000' },
    });
    fireEvent.click(approve);
    expect(
      await screen.findByText(/Hoàn 50\.000đ cho Nguyễn Văn A, đơn SUB-1029\?/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hủy bỏ' }));
    expect(screen.queryByRole('button', { name: 'Xác nhận duyệt' })).not.toBeInTheDocument();
    expect(decisionCalls(fetchMock)).toHaveLength(0);

    fireEvent.click(approve);
    const confirm = await screen.findByRole('button', { name: 'Xác nhận duyệt' });
    fireEvent.click(confirm);
    fireEvent.click(confirm);

    await waitFor(() => {
      expect(decisionCalls(fetchMock)).toHaveLength(1);
    });
    const [, init] = decisionCalls(fetchMock)[0] ?? [];
    expect(JSON.parse(typeof init?.body === 'string' ? init.body : '')).toEqual({
      decision: 'APPROVE_CUSTOMER_DISPOSES',
      approvedAmountMinor: 50_000,
    });
  });

  it('shows a decided case read-only', async () => {
    mockApi();
    renderPage(`/disputes/cases/${RETRIEVING.id}`);

    expect(await screen.findByText('TH-VNPOST-1-1234 (READY_TO_PICK)')).toBeInTheDocument();
    expect(screen.getByText('Thu hồi để kiểm tra')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Từ chối khiếu nại' })).not.toBeInTheDocument();
  });
});
