import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DisputeCasesPage } from '@/features/disputes';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import i18n from '@/lib/i18n';
import { ToastProvider } from '@/shared/ui';

/*
 * "Giải quyết tranh chấp" (DR-0046). Checked here: the open-case table, the
 * first case selected by default, evidence or its empty state, the approve
 * button that does not fit the stored return flag disabled, the rejection
 * reason required before anything is sent, and the decision body.
 */

const BASE_CASE = {
  refundCode: 'RFD-SO-1-1234',
  reason: 'QUALITY_DISPUTE',
  status: 'PROCESSING',
  currencyCode: 'VND',
  refundDestinationType: 'BANK_ACCOUNT',
  createdAt: '2026-11-05T03:00:00.000Z',
  processedAt: null,
  orderCode: 'ORD-1',
};

const SMALL = {
  ...BASE_CASE,
  id: '0d5d4a9e-1c1a-4e2a-9f7a-6b1f3c9d2a10',
  amountMinor: 120_000,
  isReturnRequired: false,
  customerNote: 'Hộp mận vừa nhận đã bị bục nát',
  isSmallClaim: true,
  subOrder: { id: 'sub-1', code: 'SUB-1029', status: 'DISPUTED', escrowStatus: 'FROZEN' },
  customer: { id: 'c-1', fullName: 'Nguyễn Văn A' },
  vendor: { id: 'v-1', name: 'HTX Mộc Châu' },
  evidence: [{ type: 'IMAGE', url: 'https://cdn.test/label.jpg' }],
};

const LARGE = {
  ...BASE_CASE,
  id: '1e6e5b0f-2d2b-4f3b-8a8b-7c2a4d0e3b21',
  reason: 'DISPUTE_WON',
  amountMinor: 450_000,
  isReturnRequired: true,
  customerNote: null,
  isSmallClaim: false,
  subOrder: { id: 'sub-2', code: 'SUB-2040', status: 'DISPUTED', escrowStatus: 'FROZEN' },
  customer: { id: 'c-2', fullName: 'Trần Thị B' },
  vendor: { id: 'v-2', name: 'HTX Tam Đảo' },
  evidence: [],
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function mockApi() {
  const fetchMock = vi.fn((url: string, init?: RequestInit): Promise<Response> => {
    const method = (init?.method ?? 'GET').toUpperCase();
    if (method === 'GET' && url.includes('/disputes/cases')) {
      return Promise.resolve(
        json({ data: [SMALL, LARGE], meta: { page: 1, limit: 20, total: 2, totalPages: 1 } }),
      );
    }
    if (method === 'POST' && url.includes('/decision')) {
      return Promise.resolve(json({ data: { ...SMALL, status: 'SUCCEEDED' } }));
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

function renderPage(route = '/disputes/cases') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <ToastProvider>
          <DisputeCasesPage />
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

  it('lists open cases and opens the first one by default', async () => {
    mockApi();
    renderPage();

    expect(await screen.findByRole('link', { name: 'SUB-1029' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(screen.getByRole('link', { name: 'SUB-2040' })).toBeInTheDocument();
    expect(screen.getAllByText('Chờ Phân xử')).toHaveLength(2);
    expect(screen.getByText('120.000')).toBeInTheDocument();
    expect(screen.getByText('Khiếu nại chất lượng')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Ảnh minh chứng 1' })).toBeInTheDocument();
    expect(screen.getByText('“Hộp mận vừa nhận đã bị bục nát”')).toBeInTheDocument();
    expect(screen.getByText('Đơn hàng giá trị nhỏ (≤ 150.000đ)')).toBeInTheDocument();
  });

  it('disables the approve button that does not fit the return flag', async () => {
    mockApi();
    renderPage();

    const dispose = await screen.findByRole('button', {
      name: 'Duyệt Hoàn tiền & Khách tự Hủy hàng',
    });
    expect(dispose).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Duyệt & Thu hồi hàng' })).toBeDisabled();
  });

  it('shows the selected case from the URL with its empty evidence', async () => {
    mockApi();
    renderPage(`/disputes/cases?case=${LARGE.id}`);

    expect(await screen.findByText('Chưa có ảnh minh chứng')).toBeInTheDocument();
    expect(screen.getByText('Khách không để lại ghi chú.')).toBeInTheDocument();
    expect(screen.getByText('Đơn hàng vượt ngưỡng 150.000đ')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Duyệt Hoàn tiền & Khách tự Hủy hàng' }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Duyệt & Thu hồi hàng' })).toBeEnabled();
  });

  it('requires a reason before sending a rejection', async () => {
    const fetchMock = mockApi();
    renderPage();

    const reject = await screen.findByRole('button', { name: 'Từ chối Khiếu nại' });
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

  it('sends an approval without notes and confirms it', async () => {
    const fetchMock = mockApi();
    renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Duyệt Hoàn tiền & Khách tự Hủy hàng' }),
    );

    await waitFor(() => {
      expect(decisionCalls(fetchMock)).toHaveLength(1);
    });
    const [, init] = decisionCalls(fetchMock)[0] ?? [];
    expect(JSON.parse(typeof init?.body === 'string' ? init.body : '')).toEqual({
      decision: 'APPROVE_CUSTOMER_DISPOSES',
    });
    expect(
      await within(document.body).findByText('Đã duyệt hoàn tiền cho đơn SUB-1029.'),
    ).toBeInTheDocument();
  });
});
