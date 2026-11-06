import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VendorProductFormPage } from '@/features/vendor-catalog/pages/vendor-product-form-page';
import { VendorProductsPage } from '@/features/vendor-catalog/pages/vendor-products-page';
import { resetHttpClientForTests } from '@/lib/http/client';

import {
  detailEnvelope,
  emptyCertifications,
  json,
  jsonBody,
  listEnvelope,
  makeProduct,
  renderWithProviders,
  signInAsVendorOwner,
} from './vendor-catalog-fixtures';

/*
 * "Đăng sản phẩm mới" is a route now, not a panel (Figma `737:29934`,
 * DR-0030), and editing reuses it (DR-0031). Three things are worth a test:
 * the list sends a click there instead of opening an overlay, the pre-publish
 * checklist counts the values being typed rather than the ones last saved, and
 * the four fields a published product locks stay locked on the page — the rule
 * the deleted panel used to carry.
 */

function stubReferenceData(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (url.includes('/certifications')) {
        return Promise.resolve(json(emptyCertifications()));
      }
      if (url.includes('/categories')) {
        return Promise.resolve(json({ data: [{ id: 'cat-1', name: 'Trà', slug: 'tra' }] }));
      }
      if (url.includes('/provinces')) {
        return Promise.resolve(json({ data: [{ id: 'p-1', name: 'Yên Bái', code: '15' }] }));
      }
      return Promise.resolve(json(listEnvelope([makeProduct()])));
    }),
  );
}

/**
 * The edit route reads its id from the path, so the page has to render inside a
 * real route rather than as a bare element: `useParams` on a `MemoryRouter`
 * with no matching `<Route>` returns an empty object, and the page would then
 * quietly behave as the create form.
 */
function renderEditRoute(): void {
  renderWithProviders(
    <Routes>
      <Route path="/vendor/products/:productId/edit" element={<VendorProductFormPage />} />
    </Routes>,
    '/vendor/products/product-1/edit',
  );
}

/** One product, in the state under test, plus the two reference lists. */
function stubProduct(status: string, overrides: Partial<Parameters<typeof makeProduct>[0]> = {}) {
  const product = makeProduct({ status, ...overrides });

  const respond = (url: string): Response => {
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
    if (url.includes('/vendor/product-variants/variant-1')) {
      return json(detailEnvelope(product));
    }
    if (url.includes('/vendor/products/product-1')) {
      return json(detailEnvelope(product));
    }
    if (url.includes('/certifications')) return json(emptyCertifications());
    return json(listEnvelope([product]));
  };

  const fetchMock = vi.fn((url: string) => Promise.resolve(respond(url)));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** The PATCH the page sent to a url, or `undefined` when it sent none. */
function patchBody(
  fetchMock: ReturnType<typeof vi.fn>,
  fragment: string,
): Record<string, unknown> | undefined {
  const call = fetchMock.mock.calls.find((entry) => {
    const [url, init] = entry as [string, RequestInit | undefined];
    return url.includes(fragment) && (init?.method ?? '').toUpperCase() === 'PATCH';
  });
  return call === undefined ? undefined : jsonBody(call[1] as RequestInit | undefined);
}

describe('VendorProductFormPage', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsVendorOwner();
    stubReferenceData();
  });

  afterEach(() => {
    cleanup();
  });

  it('sends the create button of the list to its own route', async () => {
    renderWithProviders(<VendorProductsPage />, '/vendor/products');

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Đăng sản phẩm mới' })[0]).toBeInTheDocument();
    });

    const [createButton] = screen.getAllByRole('button', { name: 'Đăng sản phẩm mới' });
    if (createButton === undefined) throw new Error('no create button');
    fireEvent.click(createButton);

    await waitFor(() => {
      expect(screen.getByTestId('pathname')).toHaveTextContent('/vendor/products/new');
    });
  });

  it('counts the checklist from what is typed, not from what is saved', async () => {
    renderWithProviders(<VendorProductFormPage />, '/vendor/products/new');

    await waitFor(() => {
      expect(screen.getByText('Kiểm tra trước khi đăng')).toBeInTheDocument();
    });

    // A blank form ticks nothing: the two entries that read the product rather
    // than the inputs — the cover photo and the certificate — cannot be ticked
    // while the product is still being created.
    expect(screen.getByText('0/5 mục đã xong')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Mô tả ngắn'), {
      target: { value: 'Trà cổ thụ Suối Giàng' },
    });

    await waitFor(() => {
      expect(screen.getByText('1/5 mục đã xong')).toBeInTheDocument();
    });
  });

  it('offers the draft save but not the review submit while creating', async () => {
    renderWithProviders(<VendorProductFormPage />, '/vendor/products/new');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Lưu bản nháp' })).toBeInTheDocument();
    });
    // Submitting needs an id; a product being created does not have one yet.
    expect(screen.queryByRole('button', { name: 'Gửi duyệt' })).not.toBeInTheDocument();
  });
});

/*
 * Moved here from `vendor-catalog-panel.test.tsx` when the quick-edit panel was
 * deleted: the lock is a rule of the form, not of the surface it was shown in
 * (DR-0012 Q9, DR-0031).
 */
describe('VendorProductFormPage — fields locked by a published product', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsVendorOwner();
  });

  afterEach(() => {
    cleanup();
  });

  it('disables the four locked fields and leaves them out of the request', async () => {
    const fetchMock = stubProduct('PUBLISHED');
    renderEditRoute();

    expect(await screen.findByLabelText('Tên sản phẩm')).toBeDisabled();
    expect(screen.getByLabelText('Đường dẫn')).toBeDisabled();
    expect(screen.getByLabelText('Ngành hàng')).toBeDisabled();
    expect(screen.getByLabelText('Mã SKU')).toBeDisabled();
    expect(screen.getByLabelText('Tỉnh xuất xứ')).toBeDisabled();

    // The blurb stays editable while published: a typo must not cost a review.
    fireEvent.change(screen.getByLabelText('Mô tả ngắn'), { target: { value: 'Mô tả mới' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => {
      expect(patchBody(fetchMock, '/vendor/products/product-1')).toBeDefined();
    });

    const body = patchBody(fetchMock, '/vendor/products/product-1') ?? {};

    // Disabling the control is only half the rule: a locked field that still
    // ships produces the 409 the disabling was meant to prevent.
    expect(body).not.toHaveProperty('name');
    expect(body).not.toHaveProperty('slug');
    expect(body).not.toHaveProperty('categoryId');
    expect(body).not.toHaveProperty('originProvinceId');
    expect(body['summary']).toBe('Mô tả mới');
  });

  it('leaves the packaging columns out of the variant request while published', async () => {
    const fetchMock = stubProduct('PUBLISHED');
    renderEditRoute();

    fireEvent.click(await screen.findByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => {
      expect(patchBody(fetchMock, '/vendor/product-variants/variant-1')).toBeDefined();
    });

    const body = patchBody(fetchMock, '/vendor/product-variants/variant-1') ?? {};

    expect(body).not.toHaveProperty('netWeightGrams');
    expect(body).not.toHaveProperty('packagingSpec');
    expect(body).not.toHaveProperty('sku');
    // Price and stock are the daily operations, and stay editable on sale.
    expect(body).toHaveProperty('priceMinor');
    expect(body).toHaveProperty('stockQuantity');
  });

  it('keeps every field editable on a draft, province list included', async () => {
    stubProduct('DRAFT');
    renderEditRoute();

    expect(await screen.findByLabelText('Tên sản phẩm')).toBeEnabled();
    expect(screen.getByLabelText('Mã SKU')).toBeEnabled();
    expect(screen.getByLabelText('Khối lượng tịnh')).toBeEnabled();

    const province = screen.getByLabelText('Tỉnh xuất xứ');
    expect(province).toBeEnabled();
    // The option value is the uuid the DTO wants, not the two-digit code.
    await waitFor(() => {
      expect(within(province).getByRole('option', { name: 'Yên Bái' })).toHaveValue('province-1');
    });
  });
});

/*
 * The album and the certificate (DR-0033, DR-0034). Both read the product on
 * the edit page; what they send is covered in `vendor-catalog-media.test.tsx`.
 */
describe('VendorProductFormPage — the album and certificate blocks', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsVendorOwner();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows the certificate with its scan, and points a current one to renewal', async () => {
    stubProduct('DRAFT', { certificateUrl: 'https://cdn.test/cert.jpg' });
    renderEditRoute();

    expect(await screen.findByText('148/QĐ-UBND')).toBeInTheDocument();
    expect(screen.getByText('UBND tỉnh Yên Bái')).toBeInTheDocument();

    const open = screen.getByRole('link', { name: /Xem giấy chứng nhận/ });
    expect(open).toHaveAttribute('href', 'https://cdn.test/cert.jpg');

    // A current certificate leads to the renewal screen instead of a form that
    // could only answer 409 (Q69); the old "contact the platform" note is gone.
    expect(screen.queryByText(/Liên hệ quản trị sàn/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Đến màn Chứng nhận' })).toHaveAttribute(
      'href',
      '/vendor/certifications',
    );
  });

  it('marks the first photo as the cover and offers the upload', async () => {
    stubProduct('DRAFT', { imageUrls: ['https://cdn.test/one.jpg', 'https://cdn.test/two.jpg'] });
    renderEditRoute();

    expect(await screen.findByText('Ảnh bìa')).toBeInTheDocument();
    expect(screen.queryByText(/chưa mở/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thêm ảnh' })).toBeEnabled();
  });

  it('says why the shipping fields are frozen on a published product', async () => {
    stubProduct('PUBLISHED');
    renderEditRoute();

    expect(await screen.findByLabelText('Khối lượng tịnh')).toBeDisabled();
    // The sentence, not only the grey box: the shop has to learn that taking
    // the product off sale is what unlocks the group.
    expect(screen.getAllByText('Tạm ẩn sản phẩm trước khi sửa mục này.').length).toBeGreaterThan(0);
  });
});
