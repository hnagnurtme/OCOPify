import { cleanup, screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VendorProductsPage } from '@/features/vendor-catalog';
import { VendorProductDetailPage } from '@/features/vendor-catalog/pages/vendor-product-detail-page';
import { resetHttpClientForTests } from '@/lib/http/client';

import {
  detailEnvelope,
  emptyCertifications,
  json,
  listEnvelope,
  makeProduct,
  renderWithProviders,
  signInAsVendorOwner,
  type ProductFixture,
} from './vendor-catalog-fixtures';

/*
 * Step 4.5b (Q37): a draft the platform refused shows why, on the list and on
 * its own page. A product without a refusal — or one already back in review —
 * shows nothing, and a code this build does not know is dropped rather than
 * printed raw.
 */

const REJECTION = {
  reasonCodes: ['MISSING_DIMENSIONS', 'IMAGES_UNCLEAR'],
  note: 'Bổ sung kích thước hộp và chụp lại ảnh bao bì.',
  rejectedAt: '2026-10-30T02:00:00.000Z',
};

const rejectedDraft = makeProduct({
  id: 'product-1',
  name: 'Mật ong rừng U Minh',
  status: 'DRAFT',
  rejection: REJECTION,
});

function mockApi(products: readonly ProductFixture[]) {
  const respond = (url: string): Response => {
    if (url.includes('/api/v1/provinces')) {
      return json({
        data: [{ id: 'province-1', code: '15', name: 'Yên Bái', regionCode: 'TDMNPB' }],
      });
    }
    if (url.includes('/api/v1/categories')) return json({ data: [] });
    if (url.includes('/vendor/product-certifications')) return json(emptyCertifications());
    const detail = /\/vendor\/products\/([^/?]+)$/.exec(new URL(url, 'http://x').pathname);
    if (detail !== null) {
      const product = products.find((candidate) => candidate.id === detail[1]);
      if (product !== undefined) return json(detailEnvelope(product));
    }
    if (url.includes('/vendor/products')) return json(listEnvelope(products));
    throw new Error(`Unmocked ${url}`);
  };

  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => Promise.resolve(respond(url))),
  );
}

function renderDetail(productId: string) {
  return renderWithProviders(
    <Routes>
      <Route path="/vendor/products/:productId" element={<VendorProductDetailPage />} />
    </Routes>,
    `/vendor/products/${productId}`,
  );
}

describe('vendor-catalog — lý do từ chối (Q37)', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsVendorOwner();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('lists every refused draft on the page with its reasons and a link', async () => {
    mockApi([rejectedDraft, makeProduct({ id: 'product-2', name: 'Trà xanh', status: 'DRAFT' })]);
    renderWithProviders(<VendorProductsPage />);

    const title = await screen.findByText('1 sản phẩm bị sàn từ chối');
    const alert = title.closest('[role="alert"]');
    expect(alert).not.toBeNull();
    const band = within(alert as HTMLElement);
    expect(band.getByRole('link', { name: 'Mật ong rừng U Minh' })).toHaveAttribute(
      'href',
      '/vendor/products/product-1',
    );
    expect(
      band.getByText(
        /Thiếu thông tin kích thước đóng gói \(DxRxC\); Hình ảnh sản phẩm không rõ ràng/,
      ),
    ).toBeInTheDocument();
    expect(band.queryByText(/Trà xanh/)).not.toBeInTheDocument();
    // The status column says "refused", not a plain draft.
    expect(screen.getByText('Bị từ chối')).toBeInTheDocument();
  });

  it('shows no band when no draft on the page was refused', async () => {
    mockApi([makeProduct({ status: 'DRAFT' })]);
    renderWithProviders(<VendorProductsPage />);

    await screen.findByText('Trà xanh Shan Tuyết cổ thụ');
    expect(screen.queryByText(/bị sàn từ chối/)).not.toBeInTheDocument();
    expect(screen.queryByText('Bị từ chối')).not.toBeInTheDocument();
  });

  it('shows the reasons, the note and the next step on the product page', async () => {
    mockApi([rejectedDraft]);
    renderDetail('product-1');

    const title = await screen.findByText(/Sàn đã từ chối sản phẩm ngày/);
    const band = title.closest('[role="alert"]');
    expect(band).not.toBeNull();
    const scope = within(band as HTMLElement);
    expect(scope.getByText('Thiếu thông tin kích thước đóng gói (DxRxC)')).toBeInTheDocument();
    expect(
      scope.getByText('Hình ảnh sản phẩm không rõ ràng hoặc không đúng thực tế'),
    ).toBeInTheDocument();
    expect(scope.getByText(/Bổ sung kích thước hộp và chụp lại ảnh bao bì\./)).toBeInTheDocument();
    expect(scope.getByText(/gửi duyệt lại/)).toBeInTheDocument();
  });

  it('shows nothing on a product already back in review', async () => {
    mockApi([makeProduct({ status: 'PENDING_REVIEW', rejection: REJECTION })]);
    renderDetail('product-1');

    await screen.findAllByText('Trà xanh Shan Tuyết cổ thụ');
    expect(screen.queryByText(/Sàn đã từ chối sản phẩm/)).not.toBeInTheDocument();
  });

  it('drops a reason code this build does not know instead of printing it', async () => {
    mockApi([
      makeProduct({
        status: 'DRAFT',
        rejection: { ...REJECTION, reasonCodes: ['SOMETHING_NEW', 'IMAGES_UNCLEAR'] },
      }),
    ]);
    renderDetail('product-1');

    await screen.findByText(/Sàn đã từ chối sản phẩm ngày/);
    expect(screen.queryByText('SOMETHING_NEW')).not.toBeInTheDocument();
    expect(screen.queryByText(/rejection\.reasons/)).not.toBeInTheDocument();
    expect(
      screen.getByText('Hình ảnh sản phẩm không rõ ràng hoặc không đúng thực tế'),
    ).toBeInTheDocument();
  });
});
