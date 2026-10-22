import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VoucherFormPanel } from '@/features/vendor-ops/components/voucher-form-panel';
import { VendorCertificationsPage } from '@/features/vendor-ops/pages/vendor-certifications-page';
import { VendorSettingsPage } from '@/features/vendor-ops/pages/vendor-settings-page';
import type { VendorVoucher } from '@/features/vendor-ops/types';
import { resetHttpClientForTests } from '@/lib/http/client';

import {
  json,
  jsonBody,
  renderWithProviders,
  signInAsVendorOwner,
} from './vendor-catalog-fixtures';

/*
 * Two rules of this surface are worth a test because both are invisible until
 * they fail: a redeemed voucher freezes five fields, and the shop profile form
 * only offers to save once something has changed.
 */

function makeVoucher(overrides: Partial<VendorVoucher> = {}): VendorVoucher {
  return {
    id: 'voucher-1',
    code: 'TRASUOI15',
    title: 'Giảm 15% trà Suối Giàng',
    description: null,
    discountType: 'PERCENTAGE',
    discountValue: 15,
    minOrderValueMinor: 250_000,
    maxDiscountMinor: 50_000,
    usageLimit: 100,
    usedCount: 0,
    startsAt: '2026-01-01T00:00:00.000Z',
    expiresAt: '2026-12-31T00:00:00.000Z',
    isActive: true,
    status: 'RUNNING',
    lockedFields: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

const PROFILE = {
  id: 'vendor-a',
  slug: 'tra-suoi-giang',
  name: 'HTX Trà Suối Giàng',
  displayName: 'Trà Suối Giàng',
  hotline: '0292 123 456',
  description: 'Trà shan tuyết cổ thụ',
  addressProvince: 'Yên Bái',
  addressDistrict: null,
  addressWard: 'Suối Giàng',
  addressDetail: 'Thôn Pang Cáng',
  logo: null,
  cover: null,
  entityType: 'COOPERATIVE',
  taxId: '5200-123-456-789',
  legalRepresentativeName: 'Giàng A Páo',
  operationalStatus: 'READY_FOR_SALE',
  isActive: true,
  isOperating: true,
  ocopStarRating: 5,
  updatedAt: '2026-10-01T00:00:00.000Z',
};

describe('VoucherFormPanel — what a redeemed voucher freezes', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsVendorOwner();
  });

  afterEach(() => {
    cleanup();
  });

  it('disables the five locked fields and leaves them out of the request', async () => {
    const fetchMock = vi.fn((url: string, init?: RequestInit) =>
      Promise.resolve(json({ data: makeVoucher({ usedCount: 7 }), url, method: init?.method })),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderWithProviders(
      <VoucherFormPanel
        voucher={makeVoucher({
          usedCount: 7,
          lockedFields: [
            'code',
            'discountType',
            'discountValue',
            'maxDiscountMinor',
            'minOrderValueMinor',
          ],
        })}
        onClose={() => undefined}
        onSaved={() => undefined}
      />,
      '/vendor/promotions',
    );

    expect(screen.getByLabelText('Mã ưu đãi')).toBeDisabled();
    expect(screen.getByLabelText('Giá trị giảm')).toBeDisabled();
    expect(screen.getByLabelText('Giảm tối đa')).toBeDisabled();
    expect(screen.getByLabelText('Đơn tối thiểu')).toBeDisabled();
    // The three a shop may still change while the voucher runs.
    expect(screen.getByLabelText('Tên hiển thị')).not.toBeDisabled();
    expect(screen.getByLabelText('Giới hạn lượt dùng')).not.toBeDisabled();
    expect(screen.getByLabelText('Kết thúc')).not.toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Lưu ưu đãi' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });

    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    const body = jsonBody(patch?.[1]);

    // A disabled control whose value still ships is exactly the 409 the
    // disabling was meant to prevent.
    expect(body).not.toHaveProperty('code');
    expect(body).not.toHaveProperty('discountValue');
    expect(body).not.toHaveProperty('minOrderValueMinor');
    expect(body).toHaveProperty('title');
  });

  it('leaves every field open on a voucher nobody has redeemed', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(json({ data: makeVoucher() }))),
    );

    renderWithProviders(
      <VoucherFormPanel
        voucher={makeVoucher()}
        onClose={() => undefined}
        onSaved={() => undefined}
      />,
      '/vendor/promotions',
    );

    expect(screen.getByLabelText('Mã ưu đãi')).not.toBeDisabled();
    expect(screen.getByLabelText('Giá trị giảm')).not.toBeDisabled();
  });
});

describe('VendorSettingsPage — the save bar', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsVendorOwner();
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(json({ data: PROFILE }))),
    );
  });

  afterEach(() => {
    cleanup();
  });

  it('stays hidden until something changes, then offers to save', async () => {
    renderWithProviders(<VendorSettingsPage />, '/vendor/settings');

    await waitFor(() => {
      expect(screen.getByLabelText('Tên hiển thị')).toHaveValue('Trà Suối Giàng');
    });

    expect(screen.queryByRole('button', { name: 'Xác thực & cập nhật' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Tên hiển thị'), {
      target: { value: 'Trà Suối Giàng 2026' },
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Xác thực & cập nhật' })).toBeInTheDocument();
    });
  });

  it('shows the operating badge and the derived OCOP star', async () => {
    renderWithProviders(<VendorSettingsPage />, '/vendor/settings');

    await waitFor(() => {
      expect(screen.getByText('Đang hoạt động')).toBeInTheDocument();
    });
    expect(screen.getByText('OCOP 5 Sao')).toBeInTheDocument();
  });
});

function makeCertification(
  id: string,
  validityState: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED',
  expiresAt: string,
) {
  return {
    id,
    vendorId: 'vendor-a',
    vendorName: 'HTX Trà Suối Giàng',
    certificationType: 'FOOD_SAFETY',
    certificateNumber: `ATTP-${id}`,
    issuingAuthority: 'Chi cục An toàn thực phẩm Yên Bái',
    issuedAt: '2026-01-01T00:00:00.000Z',
    expiresAt,
    documentAssetId: 'asset-1',
    documentUrl: 'https://signed.example/scan.pdf',
    documentMimeType: 'application/pdf',
    status: 'VERIFIED',
    isCurrent: true,
    validityState,
    verifiedAt: '2026-02-01T00:00:00.000Z',
    rejectionReason: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-02-01T00:00:00.000Z',
  };
}

describe('VendorCertificationsPage — the three validity labels', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsVendorOwner();
  });

  afterEach(() => {
    cleanup();
  });

  /*
   * Three states, three different words. The state itself is decided by the
   * server so the 30-day threshold lives in one place (DR-0025 Q28); what this
   * asserts is that the screen never collapses them into one chip.
   */
  it('prints a different word for valid, expiring and expired', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          json({
            data: [
              makeCertification('c1', 'VALID', '2027-06-01T00:00:00.000Z'),
              makeCertification('c2', 'EXPIRING_SOON', '2026-11-10T00:00:00.000Z'),
              makeCertification('c3', 'EXPIRED', '2026-01-10T00:00:00.000Z'),
            ],
            meta: { page: 1, limit: 20, total: 3, totalPages: 1, expiringSoonCount: 1 },
          }),
        ),
      ),
    );

    renderWithProviders(<VendorCertificationsPage />, '/vendor/certifications');

    await waitFor(() => {
      expect(screen.getByText('Còn hiệu lực')).toBeInTheDocument();
    });
    expect(screen.getByText('Sắp hết hạn')).toBeInTheDocument();
    expect(screen.getByText('Hết hiệu lực')).toBeInTheDocument();
    // The band at the top counts only the ones in the warning window.
    expect(screen.getByText('1 chứng nhận sắp hết hạn trong 30 ngày tới.')).toBeInTheDocument();
  });
});
