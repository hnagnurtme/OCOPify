import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VendorCertificationsPage } from '@/features/vendor-ops/pages/vendor-certifications-page';
import { resetHttpClientForTests } from '@/lib/http/client';

import { json, renderWithProviders, signInAsVendorOwner } from './vendor-catalog-fixtures';

/*
 * Figma `497:42506` (DR-0054). Two things are worth pinning because both are
 * invisible until they fail: the four counters are the server's numbers and
 * not a count of the rows on screen, and the screen never prints a reminder
 * delivery the API has no record of.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

function inDays(days: number): string {
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

function makeOcop(id: string, productName: string, expiresInDays: number, variantCount: number) {
  return {
    id,
    productId: `product-${id}`,
    productName,
    productSlug: id,
    starRating: 4,
    certificateNumber: `OCOP-${id}`,
    issuingAuthority: 'UBND tỉnh Yên Bái',
    issuedAt: '2024-01-01T00:00:00.000Z',
    expiresAt: inDays(expiresInDays),
    status: 'VERIFIED',
    isCurrent: true,
    createdAt: '2024-01-01T00:00:00.000Z',
    variantCount,
    renewsCertificationId: null,
    reviewNote: null,
  };
}

describe('VendorCertificationsPage — the OCOP tab', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsVendorOwner();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows the server counters, the table rows and the hidden products', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          json({
            data: [
              makeOcop('c1', 'Miến dong Cao Bằng', -5, 4),
              makeOcop('c2', 'Mật ong hoa rừng', 20, 4),
              makeOcop('c3', 'Trà Shan tuyết', 200, 6),
            ],
            meta: {
              page: 1,
              limit: 100,
              total: 3,
              totalPages: 1,
              // Deliberately not what the three rows would add up to.
              stats: {
                validCount: 8,
                expiringSoonCount: 2,
                expiredCount: 1,
                hiddenProductCount: 4,
              },
            },
          }),
        ),
      ),
    );

    renderWithProviders(<VendorCertificationsPage />, '/vendor/certifications');

    await waitFor(() => {
      expect(screen.getByText('Đang hiệu lực')).toBeInTheDocument();
    });
    expect(screen.getByText('8')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('4', { selector: 'p' })).toBeInTheDocument();

    expect(screen.getByText('Hết hiệu lực')).toBeInTheDocument();
    expect(screen.getByText('Cần gia hạn', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText('Còn hiệu lực')).toBeInTheDocument();
    // The lapsed product is named in the side card as well as in the table.
    expect(screen.getAllByText('Miến dong Cao Bằng').length).toBeGreaterThan(1);
  });

  it('states the reminder milestones without claiming one was sent', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          json({
            data: [makeOcop('c2', 'Mật ong hoa rừng', 60, 4)],
            meta: {
              page: 1,
              limit: 100,
              total: 1,
              totalPages: 1,
              stats: {
                validCount: 1,
                expiringSoonCount: 0,
                expiredCount: 0,
                hiddenProductCount: 0,
              },
            },
          }),
        ),
      ),
    );

    renderWithProviders(<VendorCertificationsPage />, '/vendor/certifications');

    await waitFor(() => {
      expect(screen.getByText('Lịch cảnh báo tự động')).toBeInTheDocument();
    });
    expect(screen.getByText('90 ngày trước hạn')).toBeInTheDocument();
    expect(screen.getByText('30 ngày trước hạn')).toBeInTheDocument();
    expect(screen.queryByText(/Đã gửi/)).not.toBeInTheDocument();
  });

  it('offers to resubmit a renewal the platform sent back, with its note', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          json({
            data: [
              makeOcop('c2', 'Mật ong hoa rừng', 20, 4),
              {
                ...makeOcop('r1', 'Mật ong hoa rừng', 400, 4),
                isCurrent: false,
                status: 'NEED_INFO',
                renewsCertificationId: 'c2',
                reviewNote: 'Ảnh chụp bị mờ',
              },
            ],
            meta: {
              page: 1,
              limit: 100,
              total: 2,
              totalPages: 1,
              stats: {
                validCount: 1,
                expiringSoonCount: 1,
                expiredCount: 0,
                hiddenProductCount: 0,
              },
            },
          }),
        ),
      ),
    );

    renderWithProviders(<VendorCertificationsPage />, '/vendor/certifications');

    await waitFor(() => {
      expect(screen.getByText(/Sàn cần bổ sung thông tin: Ảnh chụp bị mờ/)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Gửi bổ sung' })).toBeInTheDocument();
  });
});
