import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ProductDetailPanel } from '@/features/vendor-catalog/components/product-detail-panel';
import { ProductFormPanel } from '@/features/vendor-catalog/components/product-form-panel';
import { resetHttpClientForTests } from '@/lib/http/client';

import {
  detailEnvelope,
  json,
  jsonBody,
  makeProduct,
  renderWithProviders,
  signInAsVendorOwner,
} from './vendor-catalog-fixtures';

/*
 * The panel is where the state machine becomes visible. The two transitions a
 * shop may perform are each legal in exactly one state (DR-0012 Q7, Q17), and
 * the four locked fields of a published product are refused with a 409 — which
 * the screen must pre-empt rather than discover.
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

describe('ProductDetailPanel — which transition is offered', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsVendorOwner();
  });

  afterEach(() => {
    cleanup();
  });

  it('offers "Gửi duyệt" on a draft and nothing else', async () => {
    mockDetail('DRAFT');
    renderWithProviders(
      <ProductDetailPanel
        productId="product-1"
        onClose={() => undefined}
        onEdit={() => undefined}
      />,
    );

    expect(await screen.findByRole('button', { name: 'Gửi duyệt' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Tạm ẩn' })).not.toBeInTheDocument();
  });

  it('offers "Tạm ẩn" on a published product and withholds "Gửi duyệt"', async () => {
    mockDetail('PUBLISHED');
    renderWithProviders(
      <ProductDetailPanel
        productId="product-1"
        onClose={() => undefined}
        onEdit={() => undefined}
      />,
    );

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
    renderWithProviders(
      <ProductDetailPanel
        productId="product-1"
        onClose={() => undefined}
        onEdit={() => undefined}
      />,
    );

    expect(await screen.findByText('Chờ duyệt')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gửi duyệt' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tạm ẩn' })).not.toBeInTheDocument();
  });

  it('confirms before taking a product off sale, and calls the publication endpoint', async () => {
    const fetchMock = mockDetail('PUBLISHED');
    renderWithProviders(
      <ProductDetailPanel
        productId="product-1"
        onClose={() => undefined}
        onEdit={() => undefined}
      />,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Tạm ẩn' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tạm ẩn sản phẩm' }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find((entry) => entry[0].includes('/publication'));
      expect(call).toBeDefined();
      expect(call?.[1]?.method).toBe('DELETE');
    });
  });

  it('explains why images and certificates are read-only instead of showing dead controls', async () => {
    mockDetail('DRAFT');
    renderWithProviders(
      <ProductDetailPanel
        productId="product-1"
        onClose={() => undefined}
        onEdit={() => undefined}
      />,
    );

    expect(await screen.findByText(/Tải ảnh mới chưa mở/)).toBeInTheDocument();
    expect(screen.getByText(/Khai chứng nhận mới chưa mở/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tải ảnh/ })).not.toBeInTheDocument();
  });
});

describe('ProductFormPanel — fields locked by a published product', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsVendorOwner();
  });

  afterEach(() => {
    cleanup();
  });

  it('disables the four locked fields and leaves them out of the request', async () => {
    const fetchMock = mockDetail('PUBLISHED');
    renderWithProviders(
      <ProductFormPanel
        productId="product-1"
        onClose={() => undefined}
        onSaved={() => undefined}
      />,
    );

    const name = await screen.findByLabelText('Tên sản phẩm');
    expect(name).toBeDisabled();
    expect(screen.getByLabelText('Đường dẫn')).toBeDisabled();
    expect(screen.getByLabelText('Ngành hàng')).toBeDisabled();
    expect(screen.getByLabelText('Mã SKU')).toBeDisabled();

    // The blurb stays editable while published: a typo must not cost a review.
    fireEvent.change(screen.getByLabelText('Mô tả ngắn'), { target: { value: 'Mô tả mới' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => {
      const patch = fetchMock.mock.calls.find(
        (entry) => entry[0].includes('/vendor/products/product-1') && entry[1]?.method === 'PATCH',
      );
      expect(patch).toBeDefined();
    });

    const patch = fetchMock.mock.calls.find(
      (entry) => entry[0].includes('/vendor/products/product-1') && entry[1]?.method === 'PATCH',
    );
    const body = jsonBody(patch?.[1]);

    // Disabling the control is only half the rule: a locked field that still
    // ships produces the 409 the disabling was meant to prevent (DR-0012 Q9).
    expect(body).not.toHaveProperty('name');
    expect(body).not.toHaveProperty('slug');
    expect(body).not.toHaveProperty('categoryId');
    expect(body['summary']).toBe('Mô tả mới');
  });

  it('leaves the packaging columns out of the variant request while published', async () => {
    const fetchMock = mockDetail('PUBLISHED');
    renderWithProviders(
      <ProductFormPanel
        productId="product-1"
        onClose={() => undefined}
        onSaved={() => undefined}
      />,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => {
      const patch = fetchMock.mock.calls.find((entry) =>
        entry[0].includes('/vendor/product-variants/variant-1'),
      );
      expect(patch).toBeDefined();
    });

    const patch = fetchMock.mock.calls.find((entry) =>
      entry[0].includes('/vendor/product-variants/variant-1'),
    );
    const body = jsonBody(patch?.[1]);

    expect(body).not.toHaveProperty('netWeightGrams');
    expect(body).not.toHaveProperty('packagingSpec');
    expect(body).not.toHaveProperty('sku');
    // Price and stock are the daily operations, and stay editable on sale.
    expect(body).toHaveProperty('priceMinor');
    expect(body).toHaveProperty('stockQuantity');
  });

  it('offers a real province list on the create form', async () => {
    mockDetail('DRAFT');
    renderWithProviders(
      <ProductFormPanel
        productId={undefined}
        onClose={() => undefined}
        onSaved={() => undefined}
      />,
    );

    const province = await screen.findByLabelText('Tỉnh xuất xứ');
    expect(province).toBeEnabled();
    // The option value is the uuid the DTO wants, not the two-digit code.
    await waitFor(() => {
      expect(within(province).getByRole('option', { name: 'Yên Bái' })).toHaveValue('province-1');
    });
    expect(screen.getByRole('button', { name: 'Lưu bản nháp' })).toBeEnabled();
  });

  it('locks the province on a published product and leaves it out of the request', async () => {
    const fetchMock = mockDetail('PUBLISHED');
    renderWithProviders(
      <ProductFormPanel
        productId="product-1"
        onClose={() => undefined}
        onSaved={() => undefined}
      />,
    );

    expect(await screen.findByLabelText('Tỉnh xuất xứ')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.find(
          (entry) =>
            entry[0].includes('/vendor/products/product-1') && entry[1]?.method === 'PATCH',
        ),
      ).toBeDefined();
    });

    const patch = fetchMock.mock.calls.find(
      (entry) => entry[0].includes('/vendor/products/product-1') && entry[1]?.method === 'PATCH',
    );
    const body = jsonBody(patch?.[1]);
    expect(body).not.toHaveProperty('originProvinceId');
  });

  it('keeps every field editable on a draft', async () => {
    mockDetail('DRAFT');
    renderWithProviders(
      <ProductFormPanel
        productId="product-1"
        onClose={() => undefined}
        onSaved={() => undefined}
      />,
    );

    expect(await screen.findByLabelText('Tên sản phẩm')).toBeEnabled();
    expect(screen.getByLabelText('Mã SKU')).toBeEnabled();
    expect(screen.getByLabelText('Khối lượng tịnh')).toBeEnabled();
  });
});
