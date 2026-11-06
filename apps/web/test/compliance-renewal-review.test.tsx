import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RenewalReviewPage, RenewalsListPage } from '@/features/compliance-review';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import { ToastProvider } from '@/shared/ui';

/*
 * Renewal review (Figma `504:50694`, plan/10 4b, Q49, DR-0044 §7): the old
 * and new certificate side by side, the products that hide when the old one
 * lapses, and three decisions — approval through the existing verification
 * endpoint, the two refusals with a required note.
 */

const RENEWAL_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

function certification(overrides: Record<string, unknown>) {
  return {
    id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    status: 'VERIFIED',
    isCurrent: true,
    certificateNumber: 'OCOP-LĐ-4S-0182',
    starRating: 4,
    issuingAuthority: 'UBND tỉnh Lâm Đồng',
    issuedAt: '2023-10-15T00:00:00.000Z',
    expiresAt: '2026-10-14T00:00:00.000Z',
    submittedAt: '2023-10-01T00:00:00.000Z',
    verifiedAt: '2023-10-16T00:00:00.000Z',
    reviewNote: null,
    document: { fileName: 'CN_OCOP_2023_signed.pdf', url: 'https://signed/old.pdf' },
    ...overrides,
  };
}

const DETAIL = {
  kind: 'RENEWAL',
  renewal: certification({
    id: RENEWAL_ID,
    status: 'PENDING',
    isCurrent: false,
    certificateNumber: 'OCOP-LĐ-4S-0247',
    issuedAt: '2026-10-15T00:00:00.000Z',
    expiresAt: '2029-10-14T00:00:00.000Z',
    submittedAt: '2026-09-28T00:00:00.000Z',
    verifiedAt: null,
    document: { fileName: 'CN_OCOP_2026_giahan.pdf', url: 'https://signed/new.pdf' },
  }),
  previous: certification({}),
  product: { id: 'p1', name: 'Trà Ô Long Cầu Đất 200g' },
  vendor: { id: 'v1', name: 'HTX Trà và Dược liệu Cầu Đất' },
  affectedProducts: [
    { id: 'p1', name: 'Trà Ô Long Cầu Đất 200g', slug: 'tra-o-long', status: 'PUBLISHED' },
    { id: 'p2', name: 'Bột atiso hòa tan 20 gói', slug: 'bot-atiso', status: 'DRAFT' },
  ],
  daysUntilPreviousExpiry: 12,
};

const NEW_ID = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

const NEW_DETAIL = {
  ...DETAIL,
  kind: 'NEW',
  renewal: { ...DETAIL.renewal, id: NEW_ID, certificateNumber: 'OCOP-LĐ-3S-0001' },
  previous: null,
  daysUntilPreviousExpiry: null,
};

function listRow(overrides: Record<string, unknown>) {
  return {
    id: RENEWAL_ID,
    kind: 'RENEWAL',
    status: 'PENDING',
    certificateNumber: 'OCOP-LĐ-4S-0247',
    starRating: 4,
    submittedAt: '2026-09-28T00:00:00.000Z',
    reviewNote: null,
    product: DETAIL.product,
    vendor: DETAIL.vendor,
    previous: {
      id: DETAIL.previous.id,
      certificateNumber: 'OCOP-LĐ-4S-0182',
      expiresAt: '2026-10-14T00:00:00.000Z',
    },
    daysUntilPreviousExpiry: 12,
    ...overrides,
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('RenewalReviewPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    resetHttpClientForTests();
    setTokenProvider(() => 'token');
    fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.includes('/verification') && init?.method === 'POST') {
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      if (url.includes('/info-request') && init?.method === 'POST') {
        return Promise.resolve(json({ data: DETAIL }));
      }
      if (url.includes(`/api/v1/compliance/renewals/${NEW_ID}`)) {
        return Promise.resolve(json({ data: NEW_DETAIL }));
      }
      if (url.includes('/api/v1/compliance/renewals/dddddddd')) {
        return Promise.resolve(
          json({ status: 404, title: 'Not Found', code: 'NOT_FOUND', traceId: 't' }, 404),
        );
      }
      if (url.includes(`/api/v1/compliance/renewals/${RENEWAL_ID}`)) {
        return Promise.resolve(json({ data: DETAIL }));
      }
      if (url.includes('/api/v1/compliance/renewals')) {
        const kind = new URL(url, 'http://localhost').searchParams.get('kind');
        const rows = [
          listRow({}),
          listRow({
            id: NEW_ID,
            kind: 'NEW',
            certificateNumber: 'OCOP-LĐ-3S-0001',
            product: { id: 'p9', name: 'Mứt dâu tây' },
            previous: null,
            daysUntilPreviousExpiry: null,
          }),
        ].filter((row) => kind === null || row.kind === kind);
        return Promise.resolve(
          json({
            data: rows,
            meta: { page: 1, limit: 20, total: rows.length, totalPages: 1 },
          }),
        );
      }
      throw new Error(`Unmocked fetch call to ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  function renderAt(entry: string) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <MemoryRouter initialEntries={[entry]}>
            <Routes>
              <Route path="/compliance/certifications/renewals" element={<RenewalsListPage />} />
              <Route
                path="/compliance/certifications/renewals/:id"
                element={<RenewalReviewPage />}
              />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );
  }

  it('lists open renewals with the days left on the old certificate', async () => {
    renderAt('/compliance/certifications/renewals');

    const table = within(await screen.findByRole('table'));
    expect(await table.findByText('Trà Ô Long Cầu Đất 200g')).toBeInTheDocument();
    expect(table.getByText('Còn 12 ngày')).toBeInTheDocument();
    expect(table.getByText('Đề nghị gia hạn')).toBeInTheDocument();
  });

  it('labels each row with its kind and shows no old certificate for a new declaration', async () => {
    renderAt('/compliance/certifications/renewals');

    const table = within(await screen.findByRole('table'));
    const newRow = (await table.findByText('Mứt dâu tây')).closest('tr');
    const renewalRow = table.getByText('Trà Ô Long Cầu Đất 200g').closest('tr');
    if (newRow === null || renewalRow === null) throw new Error('rows not rendered');

    expect(within(newRow).getByText('Khai mới')).toBeInTheDocument();
    expect(within(newRow).getByText('Không có')).toBeInTheDocument();
    expect(within(newRow).queryByText(/Còn \d+ ngày/)).not.toBeInTheDocument();
    expect(within(renewalRow).getByText('Gia hạn')).toBeInTheDocument();
    expect(within(renewalRow).getByText('Còn 12 ngày')).toBeInTheDocument();
  });

  it('sends the kind filter from the URL to the API', async () => {
    renderAt('/compliance/certifications/renewals?kind=NEW');

    const table = within(await screen.findByRole('table'));
    expect(await table.findByText('Mứt dâu tây')).toBeInTheDocument();
    expect(table.queryByText('Trà Ô Long Cầu Đất 200g')).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some((call) => String(call[0]).includes('kind=NEW'))).toBe(true);
    expect(screen.getByRole('combobox', { name: 'Loại' })).toHaveValue('NEW');
  });

  it('ignores an unknown kind in the URL instead of sending it', async () => {
    renderAt('/compliance/certifications/renewals?kind=bogus');

    await within(await screen.findByRole('table')).findByText('Mứt dâu tây');
    expect(fetchMock.mock.calls.some((call) => String(call[0]).includes('kind='))).toBe(false);
  });

  it('shows a new declaration without the old-certificate column', async () => {
    renderAt(`/compliance/certifications/renewals/${NEW_ID}`);

    expect(await screen.findByText('Khai mới chứng nhận OCOP')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Chứng nhận hiện tại' })).not.toBeInTheDocument();
    expect(screen.queryByText(/hết hạn ngày/)).not.toBeInTheDocument();
    const proposed = within(screen.getByRole('region', { name: 'Chứng nhận khai mới' }));
    expect(proposed.getByText('OCOP-LĐ-3S-0001')).toBeInTheDocument();
    expect(proposed.queryByText('Đã thay đổi')).not.toBeInTheDocument();
    expect(screen.queryByText('Chứng nhận cũ hết hạn')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Phê duyệt chứng nhận' })).toBeEnabled();
  });

  it('shows the not-found state, with a way back, when the declaration is gone', async () => {
    renderAt('/compliance/certifications/renewals/dddddddd-dddd-dddd-dddd-dddddddddddd');

    expect(
      await screen.findByText('Không tìm thấy hồ sơ này; có thể đã được thẩm định'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Danh sách gia hạn' })).toBeInTheDocument();
  });

  it('compares both certificates and lists the affected products', async () => {
    renderAt(`/compliance/certifications/renewals/${RENEWAL_ID}`);

    expect(
      await screen.findByText('Chứng nhận hiện tại hết hạn ngày 14/10/2026'),
    ).toBeInTheDocument();
    expect(screen.getByText(/1 sản phẩm sẽ tự động ẩn/)).toBeInTheDocument();

    const proposed = within(screen.getByRole('region', { name: 'Dữ liệu gia hạn mới' }));
    // The number changed, the authority did not.
    expect(proposed.getByText('OCOP-LĐ-4S-0247').textContent).toContain('Đã thay đổi');
    expect(proposed.getByText('UBND tỉnh Lâm Đồng').textContent).not.toContain('Đã thay đổi');
    expect(proposed.getByRole('link', { name: 'Xem CN_OCOP_2026_giahan.pdf' })).toHaveAttribute(
      'href',
      'https://signed/new.pdf',
    );

    expect(screen.getByText('Bột atiso hòa tan 20 gói')).toBeInTheDocument();
    expect(screen.getByText('Tạm ẩn')).toBeInTheDocument();
    expect(screen.getByText('Đang bán')).toBeInTheDocument();
  });

  it('requires a note before sending the renewal back', async () => {
    renderAt(`/compliance/certifications/renewals/${RENEWAL_ID}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Yêu cầu bổ sung' }));

    expect(await screen.findByText('Vui lòng nhập lý do trước khi tiếp tục.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some((call) => String(call[0]).includes('/info-request'))).toBe(
      false,
    );

    fireEvent.change(screen.getByLabelText('Lý do / ghi chú thẩm định'), {
      target: { value: 'Thiếu bản scan quyết định có dấu' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Yêu cầu bổ sung' }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find((entry) => String(entry[0]).includes('/info-request'));
      const body = (call?.[1] as RequestInit | undefined)?.body;
      expect(typeof body === 'string' ? JSON.parse(body) : null).toEqual({
        note: 'Thiếu bản scan quyết định có dấu',
      });
    });
  });

  it('approves through the existing verification endpoint', async () => {
    renderAt(`/compliance/certifications/renewals/${RENEWAL_ID}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Phê duyệt gia hạn' }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some((call) =>
          String(call[0]).includes(
            `/api/v1/admin/product-certifications/${RENEWAL_ID}/verification`,
          ),
        ),
      ).toBe(true);
    });
    expect(await screen.findByText('Đã phê duyệt gia hạn chứng nhận')).toBeInTheDocument();
  });
});
