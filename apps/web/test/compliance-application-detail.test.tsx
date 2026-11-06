import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApplicationDetailPage } from '@/features/compliance-review/pages/application-detail-page';
import { ToastProvider } from '@/shared/ui';

/*
 * The hồ sơ detail of Figma `225:12949` (DR-0044): four sections on the left,
 * decisions in the header in Figma's order.
 */

const APPLICATION = {
  id: '1a2b3c4d-0000-0000-0000-000000000000',
  status: 'SUBMITTED',
  entityType: 'COOPERATIVE',
  legalName: 'HTX Nông Sản Chư Sê',
  taxId: '0123456789',
  hotline: '0912345678',
  legalRepName: 'Nguyễn Văn Đại Diện',
  legalRepCccd: '001203040506',
  addressProvince: 'Gia Lai',
  addressWard: 'Xã Chư Pơng',
  addressDetail: 'Thôn 1',
  pickupAddressProvince: 'Gia Lai',
  pickupAddressWard: 'Xã Chư Pơng',
  pickupAddressDetail: 'Thôn 1',
  bankCode: 'TCB',
  bankName: 'Techcombank',
  bankAccountNumber: '1903456789',
  bankAccountHolder: 'HTX NONG SAN CHU SE',
  submittedAt: '2026-11-05T08:30:00.000Z',
  reviewDueAt: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString(),
  documents: [],
  products: [
    {
      id: 'p-1',
      applicationId: '1a2b3c4d-0000-0000-0000-000000000000',
      productName: 'Cà phê bột nguyên chất 500g',
      starRating: 3,
      issuedDate: '2022-05-15T00:00:00.000Z',
      expiresAt: '2027-05-15T00:00:00.000Z',
    },
  ],
  events: [],
};

vi.mock('@/features/compliance-review/api/use-application-detail', () => ({
  useApplicationDetail: () => ({
    data: APPLICATION,
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

vi.mock('@/features/compliance-review/api/use-review-actions', () => ({
  useRequestInfo: () => ({ mutate: vi.fn(), isPending: false }),
  useRejectApplication: () => ({ mutate: vi.fn(), isPending: false }),
  useAcceptApplication: () => ({ mutate: vi.fn(), isPending: false }),
}));

describe('ApplicationDetailPage', () => {
  afterEach(() => {
    cleanup();
  });

  it('shows the wizard steps and the decisions in order', () => {
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <MemoryRouter initialEntries={[`/compliance/applications/${APPLICATION.id}`]}>
            <Routes>
              <Route path="/compliance/applications/:id" element={<ApplicationDetailPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );

    for (const heading of [
      'Khai báo pháp lý',
      'Chứng nhận OCOP',
      'Thiết lập gian hàng',
      '2. Thông tin Người đại diện',
      '3. Tài khoản nhận tiền',
    ]) {
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
    }
    expect(screen.getByText('HS-1A2B3C4D')).toBeInTheDocument();
    expect(screen.getByText('Techcombank')).toBeInTheDocument();
    expect(screen.getByText('1903456789')).toBeInTheDocument();
    expect(screen.getByText('HTX NONG SAN CHU SE')).toBeInTheDocument();

    const labels = screen
      .getAllByRole('button')
      .map((button) => button.textContent)
      .filter(
        (label) => label === 'Từ chối' || label === 'Yêu cầu bổ sung' || label === 'Phê duyệt',
      );
    expect(labels).toEqual(['Từ chối', 'Yêu cầu bổ sung', 'Phê duyệt']);
  });
});
