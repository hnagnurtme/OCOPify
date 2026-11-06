import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OcopCertificationsPage } from '@/features/compliance-review/pages/ocop-certifications-page';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';

/*
 * `/compliance/certifications` (Figma `226:15709`, DR-0044 §5): product OCOP
 * certificates from `admin/certification-expiries`, and a manual-add button
 * that stays disabled until the desk may upload the certificate scan.
 */

const ROW = {
  id: 'cert-1',
  kind: 'PRODUCT_OCOP',
  certificateNumber: 'QD-123/2025',
  issuingAuthority: 'UBND tỉnh Gia Lai',
  expiresAt: '2027-05-15T00:00:00.000Z',
  daysRemaining: 190,
  validityState: 'VALID',
  vendor: { id: 'v-1', name: 'HTX Nông Sản Chư Sê' },
  product: { id: 'p-1', name: 'Cà phê bột nguyên chất', starRating: 3 },
  hiddenProductCount: 0,
};

describe('OcopCertificationsPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    resetHttpClientForTests();
    setTokenProvider(() => 'token');
    fetchMock = vi.fn((url: string) => {
      if (!url.includes('/api/v1/admin/certification-expiries')) {
        throw new Error(`Unmocked fetch call to ${url}`);
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            data: [ROW, { ...ROW, id: 'cert-2', product: null, validityState: 'EXPIRED' }],
            meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  function renderPage() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/compliance/certifications']}>
          <OcopCertificationsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  it('lists product OCOP certificates with their stars and state', async () => {
    renderPage();

    expect(await screen.findByText('Cà phê bột nguyên chất')).toBeInTheDocument();
    expect(screen.getAllByText('QD-123/2025').length).toBeGreaterThan(0);
    const table = within(screen.getByRole('table'));
    expect(table.getByText('OCOP 3 sao')).toBeInTheDocument();
    expect(table.getByText('Còn hiệu lực')).toBeInTheDocument();
    expect(table.getByText('Đã hết hạn')).toBeInTheDocument();

    const url = String(fetchMock.mock.calls[0]?.[0]);
    expect(url).toContain('kind=PRODUCT_OCOP');
    expect(url).toContain('withinDays=365');
  });

  it('keeps "Thêm thủ công" disabled and says why', async () => {
    renderPage();

    const add = await screen.findByRole('button', { name: /Thêm thủ công/ });
    expect(add).toBeDisabled();
    expect(add).toHaveAccessibleDescription(/Chưa mở cho bàn Kiểm duyệt/);
  });
});
