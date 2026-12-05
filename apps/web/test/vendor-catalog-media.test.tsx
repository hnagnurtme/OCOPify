import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VendorProductFormPage } from '@/features/vendor-catalog/pages/vendor-product-form-page';
import { resetHttpClientForTests } from '@/lib/http/client';

import {
  detailEnvelope,
  emptyCertifications,
  json,
  jsonBody,
  listEnvelope,
  makeProduct,
  problemJson,
  renderWithProviders,
  signInAsVendorOwner,
  type ProductFixture,
} from './vendor-catalog-fixtures';

/*
 * The album and the certificate block of the product form (plan/12 §3a,
 * DR-0055). What matters here is the order things are sent in, what each file
 * is allowed to do to the API, and what the shop is told when the create page
 * cannot finish the job.
 */

class FakeXhr {
  upload = { addEventListener: vi.fn() };
  status = 200;
  private listeners = new Map<string, () => void>();
  open = vi.fn();
  setRequestHeader = vi.fn();
  addEventListener = (event: string, handler: () => void) => {
    this.listeners.set(event, handler);
  };
  send = vi.fn(() => {
    this.listeners.get('load')?.();
  });
}

interface ApiStub {
  /** `METHOD /path` of every call, in the order the page made them. */
  trace: string[];
  bodies: Map<string, Record<string, unknown>>;
}

interface StubOptions {
  product?: ProductFixture;
  /** Answer 500 to the nth photo attach (1-based). */
  failAttachAt?: number;
  /** Answer 422 to `POST .../submission`. */
  submissionRefused?: boolean;
}

function asset(id: string): Record<string, unknown> {
  return {
    id,
    storageKey: `media/products/${id}`,
    originalFileName: `${id}.jpg`,
    mimeType: 'image/jpeg',
    sizeBytes: 10,
    width: 800,
    height: 800,
    visibility: 'PUBLIC',
    status: 'PENDING',
    createdAt: '2026-11-06T00:00:00.000Z',
    updatedAt: '2026-11-06T00:00:00.000Z',
  };
}

function stubApi({ product, failAttachAt, submissionRefused = false }: StubOptions = {}): ApiStub {
  const stub: ApiStub = { trace: [], bodies: new Map() };
  const current = product ?? makeProduct({ status: 'DRAFT' });
  const created = makeProduct({ id: 'product-new', status: 'DRAFT' });
  let uploads = 0;
  let attaches = 0;

  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const method = (init?.method ?? 'GET').toUpperCase();
      const path = url.slice(url.indexOf('/api/v1') + '/api/v1'.length).split('?')[0] ?? '';
      const key = `${method} ${path}`;
      stub.trace.push(key);
      if (init?.body !== undefined) stub.bodies.set(key, jsonBody(init));

      if (path === '/provinces') {
        return Promise.resolve(
          json({ data: [{ id: 'province-1', code: '15', name: 'Yên Bái', regionCode: 'X' }] }),
        );
      }
      if (path === '/categories') {
        return Promise.resolve(
          json({
            data: [
              {
                id: 'category-1',
                slug: 'tra',
                name: 'Trà',
                parentId: null,
                image: null,
                sortOrder: 0,
              },
            ],
          }),
        );
      }
      if (key === 'POST /vendor/media/uploads') {
        uploads += 1;
        return Promise.resolve(
          json({
            data: {
              uploadUrl: 'https://bucket.test/put',
              asset: asset(`asset-${String(uploads)}`),
            },
          }),
        );
      }
      if (path.startsWith('/vendor/media/') && path.endsWith('/confirmation')) {
        return Promise.resolve(json({ data: asset(path.split('/')[3] ?? 'asset') }));
      }
      if (key === 'POST /vendor/products/product-new/images') {
        attaches += 1;
        if (attaches === failAttachAt) return Promise.resolve(problemJson(500, 'boom'));
        return Promise.resolve(json(detailEnvelope(created), 201));
      }
      if (key === 'POST /vendor/products/product-1/images') {
        return Promise.resolve(json(detailEnvelope(current), 201));
      }
      if (path.endsWith('/certifications') && method === 'POST') {
        return Promise.resolve(json({ data: { id: 'certification-new' } }, 201));
      }
      if (key === 'POST /vendor/products') {
        return Promise.resolve(json(detailEnvelope(created), 201));
      }
      if (key === 'POST /vendor/products/product-new/variants') {
        return Promise.resolve(json(detailEnvelope(created), 201));
      }
      if (key === 'POST /vendor/products/product-1/submission') {
        return Promise.resolve(
          submissionRefused
            ? problemJson(422, 'Hãy chọn danh mục cho sản phẩm trước khi gửi duyệt')
            : json(detailEnvelope(current)),
        );
      }
      if (path === '/vendor/products/product-new') {
        return Promise.resolve(json(detailEnvelope(created)));
      }
      if (
        path.startsWith('/vendor/products/product-1') ||
        path.startsWith('/vendor/product-images')
      ) {
        return Promise.resolve(json(detailEnvelope(current)));
      }
      if (path === '/vendor/product-certifications') {
        return Promise.resolve(json(emptyCertifications()));
      }
      return Promise.resolve(json(listEnvelope([current])));
    }),
  );

  return stub;
}

function renderRoutes(route: string, readOnly = false): void {
  renderWithProviders(
    <Routes>
      <Route path="/vendor/products/new" element={<VendorProductFormPage />} />
      <Route path="/vendor/products/:productId/edit" element={<VendorProductFormPage />} />
      <Route
        path="/vendor/products/:productId"
        element={<VendorProductFormPage isReadOnly={readOnly} />}
      />
      <Route path="/vendor/products" element={<p>danh sách</p>} />
    </Routes>,
    route,
  );
}

function photo(name = 'cover.jpg'): File {
  return new File(['x'], name, { type: 'image/jpeg' });
}

function scan(name = 'quyet-dinh.pdf'): File {
  return new File(['x'], name, { type: 'application/pdf' });
}

async function fillCertificate(file: File): Promise<void> {
  fireEvent.change(screen.getByLabelText('Số quyết định'), { target: { value: '148/QĐ-UBND' } });
  fireEvent.change(screen.getByLabelText('Cơ quan cấp'), {
    target: { value: 'UBND tỉnh Yên Bái' },
  });
  fireEvent.change(screen.getByLabelText('Ngày cấp'), { target: { value: '2025-06-15' } });
  fireEvent.change(screen.getByLabelText('Ngày hết hiệu lực'), {
    target: { value: '2030-06-15' },
  });
  await userEvent.upload(screen.getByLabelText('Tệp quyết định'), file);
}

async function fillRequiredFields(): Promise<void> {
  fireEvent.change(await screen.findByLabelText('Tên sản phẩm'), {
    target: { value: 'Trà shan tuyết' },
  });
  fireEvent.change(screen.getByLabelText('Đường dẫn'), { target: { value: 'tra-shan-tuyet' } });
  await waitFor(() => {
    expect(
      within(screen.getByLabelText('Ngành hàng')).getByRole('option', { name: 'Trà' }),
    ).toBeInTheDocument();
  });
  fireEvent.change(screen.getByLabelText('Ngành hàng'), { target: { value: 'category-1' } });
  fireEvent.change(screen.getByLabelText('Tỉnh xuất xứ'), { target: { value: 'province-1' } });
  fireEvent.change(screen.getByLabelText('Mã SKU'), { target: { value: 'TRA-1' } });
  fireEvent.change(screen.getByLabelText('Tên quy cách'), { target: { value: 'Túi 200 g' } });
  fireEvent.change(screen.getByLabelText('Giá bán'), { target: { value: '120000' } });
}

describe('VendorProductFormPage — photos and certificate', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsVendorOwner();
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  describe('edit page', () => {
    it('labels every photo with where it stands with the platform', async () => {
      stubApi({
        product: makeProduct({
          status: 'DRAFT',
          imageUrls: ['https://cdn.test/1.jpg', 'https://cdn.test/2.jpg', 'https://cdn.test/3.jpg'],
          imageStatuses: ['PUBLISHED', 'PENDING', 'REJECTED'],
        }),
      });
      renderRoutes('/vendor/products/product-1/edit');

      expect(await screen.findByText('Đã duyệt')).toBeInTheDocument();
      expect(screen.getByText('Chờ duyệt')).toBeInTheDocument();
      expect(screen.getByText('Bị từ chối')).toBeInTheDocument();
      expect(screen.queryByText(/Liên hệ quản trị sàn|chưa mở/)).not.toBeInTheDocument();
    });

    it('uploads a photo in three hops and attaches the confirmed asset', async () => {
      const api = stubApi();
      renderRoutes('/vendor/products/product-1/edit');

      await userEvent.upload(await screen.findByLabelText('Thêm ảnh'), photo());

      await waitFor(() => {
        expect(api.trace).toContain('POST /vendor/products/product-1/images');
      });

      const hops = api.trace.filter(
        (entry) => entry.includes('/vendor/media/') || entry.endsWith('/images'),
      );
      expect(hops).toEqual([
        'POST /vendor/media/uploads',
        'POST /vendor/media/asset-1/confirmation',
        'POST /vendor/products/product-1/images',
      ]);
      expect(api.bodies.get('POST /vendor/media/uploads')).toMatchObject({
        purpose: 'PRODUCT_IMAGE',
      });
      expect(api.bodies.get('POST /vendor/products/product-1/images')).toEqual({
        assetId: 'asset-1',
      });
    });

    it('removes a photo and moves another to the front as the cover', async () => {
      const api = stubApi({
        product: makeProduct({
          status: 'DRAFT',
          imageUrls: ['https://cdn.test/1.jpg', 'https://cdn.test/2.jpg'],
        }),
      });
      renderRoutes('/vendor/products/product-1/edit');

      fireEvent.click(await screen.findByRole('button', { name: 'Đặt ảnh 2 làm ảnh bìa' }));
      await waitFor(() => {
        expect(api.bodies.get('PUT /vendor/products/product-1/image-order')).toEqual({
          imageIds: ['image-2', 'image-1'],
        });
      });

      fireEvent.click(screen.getByRole('button', { name: 'Gỡ ảnh 1' }));
      const confirmDialog = await screen.findByRole('dialog');
      fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Gỡ ảnh 1' }));
      await waitFor(() => {
        expect(api.trace).toContain('DELETE /vendor/product-images/image-1');
      });
    });

    it('declares a new certificate with its file as pending', async () => {
      const api = stubApi();
      renderRoutes('/vendor/products/product-1/edit');

      await screen.findByLabelText('Số quyết định');
      await fillCertificate(scan());
      fireEvent.click(screen.getByRole('button', { name: 'Gửi chứng nhận chờ xác minh' }));

      await waitFor(() => {
        expect(api.trace).toContain('POST /vendor/products/product-1/certifications');
      });
      expect(api.bodies.get('POST /vendor/media/uploads')).toMatchObject({
        purpose: 'CERTIFICATION_DOCUMENT',
      });
      expect(api.bodies.get('POST /vendor/products/product-1/certifications')).toMatchObject({
        starRating: 5,
        certificateNumber: '148/QĐ-UBND',
        issuingAuthority: 'UBND tỉnh Yên Bái',
        documentAssetId: 'asset-1',
        isCurrent: false,
      });
    });

    it('does not send a half-filled certificate', async () => {
      const api = stubApi();
      renderRoutes('/vendor/products/product-1/edit');

      fireEvent.change(await screen.findByLabelText('Số quyết định'), {
        target: { value: '148/QĐ-UBND' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Gửi chứng nhận chờ xác minh' }));

      expect(await screen.findByText(/Điền đủ số quyết định/)).toBeInTheDocument();
      expect(api.trace).not.toContain('POST /vendor/products/product-1/certifications');
    });

    it('offers no second declaration while one waits for the platform', async () => {
      stubApi({
        product: makeProduct({
          status: 'DRAFT',
          certificateUrl: 'https://cdn.test/cert.pdf',
          certificateStatus: 'PENDING',
          certificateIsCurrent: false,
        }),
      });
      renderRoutes('/vendor/products/product-1/edit');

      expect(await screen.findByText(/đang chờ sàn xác minh/)).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Gửi chứng nhận chờ xác minh' }),
      ).not.toBeInTheDocument();
    });

    it('shows an empty category, not the first option, for the hidden temporary one', async () => {
      stubApi({ product: makeProduct({ status: 'DRAFT', categoryId: 'category-hidden' }) });
      renderRoutes('/vendor/products/product-1/edit');

      const category = await screen.findByLabelText('Ngành hàng');
      await waitFor(() => {
        expect(within(category).getByRole('option', { name: 'Trà' })).toBeInTheDocument();
      });
      await waitFor(() => {
        expect(category).toHaveValue('');
      });
      expect(screen.getByText(/đang ở danh mục tạm/)).toBeInTheDocument();
    });

    it('tells the shop to pick a category when review is refused for the temporary one', async () => {
      stubApi({ submissionRefused: true });
      renderRoutes('/vendor/products/product-1', true);

      fireEvent.click(await screen.findByRole('button', { name: 'Gửi duyệt' }));

      expect(
        await screen.findByText('Chọn ngành hàng cho sản phẩm trước khi gửi duyệt.'),
      ).toBeInTheDocument();
    });
  });

  describe('create page', () => {
    it('keeps photos and the certificate local, then sends them in order once the product exists', async () => {
      const api = stubApi();
      renderRoutes('/vendor/products/new');

      await fillRequiredFields();
      await userEvent.upload(screen.getByLabelText('Thêm ảnh'), [photo('a.jpg'), photo('b.jpg')]);
      await fillCertificate(scan());

      // Nothing has gone to the API for the files yet: there is no id to send them to.
      expect(api.trace.some((entry) => entry.includes('/vendor/media/'))).toBe(false);
      expect(screen.getAllByText('Chưa tải lên')).toHaveLength(2);

      fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));

      await waitFor(() => {
        expect(screen.getByText('danh sách')).toBeInTheDocument();
      });

      const sent = api.trace.filter(
        (entry) =>
          entry.startsWith('POST /vendor/products') ||
          entry.startsWith('POST /vendor/media/uploads'),
      );
      expect(sent).toEqual([
        'POST /vendor/products',
        'POST /vendor/products/product-new/variants',
        'POST /vendor/media/uploads',
        'POST /vendor/products/product-new/images',
        'POST /vendor/media/uploads',
        'POST /vendor/products/product-new/images',
        'POST /vendor/media/uploads',
        'POST /vendor/products/product-new/certifications',
      ]);
    });

    it('moves to the edit page and names what did not go up when a file fails', async () => {
      const api = stubApi({ failAttachAt: 2 });
      renderRoutes('/vendor/products/new');

      await fillRequiredFields();
      await userEvent.upload(screen.getByLabelText('Thêm ảnh'), [photo('a.jpg'), photo('b.jpg')]);
      fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));

      expect(
        await screen.findByText('Sản phẩm đã được tạo, nhưng còn tệp chưa tải lên'),
      ).toBeInTheDocument();
      expect(screen.getByTestId('pathname')).toHaveTextContent('/vendor/products/product-new/edit');
      expect(screen.getByText(/Ảnh b\.jpg chưa tải lên/)).toBeInTheDocument();
      expect(screen.queryByText(/Ảnh a\.jpg chưa tải lên/)).not.toBeInTheDocument();
      // The product stays: nothing is deleted to make the failure tidy.
      expect(api.trace).not.toContain('DELETE /vendor/products/product-new');
    });

    it('stops before creating anything when the certificate is half filled', async () => {
      const api = stubApi();
      renderRoutes('/vendor/products/new');

      await fillRequiredFields();
      fireEvent.change(screen.getByLabelText('Số quyết định'), {
        target: { value: '148/QĐ-UBND' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));

      expect(await screen.findByText(/Điền đủ số quyết định/)).toBeInTheDocument();
      expect(api.trace).not.toContain('POST /vendor/products');
    });

    it('creates the product with no files at all, as before', async () => {
      const api = stubApi();
      renderRoutes('/vendor/products/new');

      await fillRequiredFields();
      fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));

      await waitFor(() => {
        expect(screen.getByText('danh sách')).toBeInTheDocument();
      });
      expect(api.trace.some((entry) => entry.includes('/vendor/media/'))).toBe(false);
    });
  });
});
