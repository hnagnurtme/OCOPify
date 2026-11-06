import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VendorProductDetailPage } from '@/features/vendor-catalog/pages/vendor-product-detail-page';
import { resetHttpClientForTests } from '@/lib/http/client';

import {
  detailEnvelope,
  json,
  makeProduct,
  renderWithProviders,
  signInAsVendorOwner,
} from './vendor-catalog-fixtures';

/*
 * The detail page is where the state machine becomes visible: the two
 * transitions a shop may perform are each legal in exactly one state (DR-0012
 * Q7, Q17). The locked fields of a published product moved to
 * `vendor-product-form-page.test.tsx` with the form itself (DR-0031).
 */

function mockDetail(status: string) {
  const product = makeProduct({ status });

  const respond = (url: string, init?: RequestInit): Response => {
    if (url.includes('/api/v1/provinces')) {
      return json({
        data: [{ id: 'province-1', code: '15', name: 'Yên Bái', regionCode: 'TDMNPB' }],
      });
    }
    if (url.includes('/api/v1/categories')) {
      return json({
        data: [
          { id: 'category-1', slug: 'tra', name: 'Trà', parentId: null, image: null, sortOrder: 0 },
        ],
      });
    }
    if (url.includes('/vendor/products/product-1/submission')) {
      return json(detailEnvelope(makeProduct({ status: 'PENDING_REVIEW' })));
    }
    if (url.includes('/vendor/products/product-1/publication')) {
      return json(detailEnvelope(makeProduct({ status: 'DRAFT' })));
    }
    if (url.includes('/vendor/product-variants/variant-1')) {
      return json(detailEnvelope(product));
    }
    if (url.includes('/vendor/products/product-1')) {
      const method = (init?.method ?? 'GET').toUpperCase();
      if (method === 'PATCH') return json(detailEnvelope(product));
      return json(detailEnvelope(product));
    }
    if (url.includes('/vendor/products'))
      return json({
        data: [],
        meta: {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 0,
          stats: { sellingSkuCount: 0, lowStockCount: 0, outOfStockCount: 0 },
        },
      });

    throw new Error(`Unmocked ${url}`);
  };

  // The handler is written synchronously and wrapped once: `fetch` has to
  // answer with a promise, and an `async` body with no `await` in it is an
  // ESLint error rather than a style preference.
  const fetchMock = vi.fn((url: string, init?: RequestInit) => Promise.resolve(respond(url, init)));

  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** The page reads its id from the route, so the route is part of the fixture. */
function renderDetailPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/vendor/products/:productId" element={<VendorProductDetailPage />} />
    </Routes>,
    '/vendor/products/product-1',
  );
}

describe('VendorProductDetailPage — which transition is offered', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsVendorOwner();
  });

  afterEach(() => {
    cleanup();
  });

  it('offers "Gửi duyệt" on a draft and nothing else', async () => {
    mockDetail('DRAFT');
    renderDetailPage();

    expect(await screen.findByRole('button', { name: 'Gửi duyệt' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Tạm ẩn' })).not.toBeInTheDocument();
  });

  it('offers "Tạm ẩn" on a published product and withholds "Gửi duyệt"', async () => {
    mockDetail('PUBLISHED');
    renderDetailPage();

    expect(await screen.findByRole('button', { name: 'Tạm ẩn' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Gửi duyệt' })).not.toBeInTheDocument();
  });

  /*
   * `PENDING_REVIEW` is the state where the shop can do neither: it has already
   * submitted, and the platform has not published yet. Offering a greyed-out
   * pair of buttons here would suggest the shop is waiting on itself.
   */
  it('offers neither transition while the product is in review', async () => {
    mockDetail('PENDING_REVIEW');
    renderDetailPage();

    /* The state is printed twice on purpose — beside the title and in the
       "Thông tin đăng bán" card — exactly as the edit screen prints it. */
    expect(await screen.findAllByText('Chờ duyệt')).not.toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Gửi duyệt' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tạm ẩn' })).not.toBeInTheDocument();
  });

  it('confirms before taking a product off sale, and calls the publication endpoint', async () => {
    const fetchMock = mockDetail('PUBLISHED');
    renderDetailPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Tạm ẩn' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tạm ẩn sản phẩm' }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find((entry) => entry[0].includes('/publication'));
      expect(call).toBeDefined();
      expect(call?.[1]?.method).toBe('DELETE');
    });
  });

  it('shows the album and certificate without upload controls, and without the old notes', async () => {
    mockDetail('DRAFT');
    renderDetailPage();

    expect(await screen.findByText('Hình ảnh sản phẩm')).toBeInTheDocument();
    expect(screen.queryByText(/chưa mở|Liên hệ quản trị sàn/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Thêm ảnh' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Gửi chứng nhận chờ xác minh' }),
    ).not.toBeInTheDocument();
  });
});
