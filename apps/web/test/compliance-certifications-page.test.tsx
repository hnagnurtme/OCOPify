import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OcopCertificationsPage } from '@/features/compliance-review/pages/ocop-certifications-page';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import { ToastProvider } from '@/shared/ui';

/*
 * `/compliance/certifications` (Figma `226:15709`, DR-0044 §5, DR-0062):
 * unifies product OCOP certificates (`?tab=ocop`, default) and cooperative
 * facility licences (`?tab=facility`) under a single Compliance sidebar item.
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

const FACILITY_ROW = {
  id: 'fac-1',
  vendorId: 'v-1',
  vendorName: 'HTX Nông Sản Chư Sê',
  certificationType: 'FOOD_SAFETY',
  certificateNumber: 'ATTP-88/2026',
  issuingAuthority: 'Chi cục ATTP Gia Lai',
  issuedAt: '2026-01-10T00:00:00.000Z',
  expiresAt: '2028-01-10T00:00:00.000Z',
  status: 'PENDING',
  rejectionReason: null,
  documentMediaId: 'media-1',
  documentUrl: 'https://cdn.example.com/attp.pdf',
  verifiedById: null,
  verifiedAt: null,
  createdAt: '2026-02-01T00:00:00.000Z',
  updatedAt: '2026-02-01T00:00:00.000Z',
};

describe('OcopCertificationsPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    resetHttpClientForTests();
    setTokenProvider(() => 'token');
    fetchMock = vi.fn((url: string) => {
      if (url.includes('/api/v1/admin/certification-expiries')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [ROW, { ...ROW, id: 'cert-2', product: null, validityState: 'EXPIRED' }],
              meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      if (url.includes('/api/v1/admin/vendor-certifications')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [FACILITY_ROW],
              meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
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

  function renderPage(initialEntry = '/compliance/certifications') {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            <OcopCertificationsPage />
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );
  }

  it('lists product OCOP certificates with their stars and state on the default tab', async () => {
    renderPage();

    expect(await screen.findByText('Cà phê bột nguyên chất')).toBeInTheDocument();
    expect(screen.getAllByText('QD-123/2025').length).toBeGreaterThan(0);
    const table = within(screen.getByRole('table'));
    expect(table.getByText('OCOP 3 sao')).toBeInTheDocument();
    expect(table.getByText('Còn hiệu lực')).toBeInTheDocument();
    expect(table.getByText('Đã hết hạn')).toBeInTheDocument();

    const url = String(fetchMock.mock.calls[0]?.[0]);
    expect(url).toContain('kind=PRODUCT_OCOP');
    expect(url).toContain('state=ALL');
  });

  it('filters by the state in the URL, on the same 30 days as the badge', async () => {
    renderPage('/compliance/certifications?state=VALID');

    expect(await screen.findByText('Cà phê bột nguyên chất')).toBeInTheDocument();
    const url = String(fetchMock.mock.calls[0]?.[0]);
    expect(url).toContain('state=VALID');
    expect(url).toContain('withinDays=30');
  });

  it('switches to the cooperative facility licences tab and hides admin-only vendor links from desk officers', async () => {
    renderPage('/compliance/certifications');

    expect(await screen.findByText('Cà phê bột nguyên chất')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Giấy phép cơ sở HTX' }));

    expect(await screen.findByText('Chi cục ATTP Gia Lai')).toBeInTheDocument();
    expect(screen.getByText('ATTP-88/2026')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'HTX Nông Sản Chư Sê' })).toBeNull();
    expect(screen.getByText('HTX Nông Sản Chư Sê')).toBeInTheDocument();
  });

  it('keeps "Thêm thủ công" disabled and says why', async () => {
    renderPage();

    const add = await screen.findByRole('button', { name: /Thêm thủ công/ });
    expect(add).toBeDisabled();
    expect(add).toHaveAccessibleDescription(/Chưa mở cho bàn Kiểm duyệt/);
  });
});
