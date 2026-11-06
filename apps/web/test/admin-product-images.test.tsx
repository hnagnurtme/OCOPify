import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { AdminProductsPage } from '@/features/admin-products';
import { ProductImageReviewSection } from '@/features/admin-products/components/product-image-review-section';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import i18n from '@/lib/i18n';
import { ToastProvider } from '@/shared/ui';

import { makeSessionContext, makeUser } from './fixtures/auth';

/*
 * The image half of moderation (DR-0055): the "Ảnh chờ duyệt" tab and the
 * per-image status and buttons on the product page. What is proven here: the
 * tab reads `admin/product-images`, approve and reject POST the right path, a
 * decided image leaves the queue, the detail cache is written from the
 * response, and a 409 sentence reaches the screen word for word.
 */

type ImageStatus = 'PENDING' | 'PUBLISHED' | 'REJECTED';

interface ImageRow {
  id: string;
  status: ImageStatus;
}

const PRODUCT_ID = 'p-1';
const PRODUCT_NAME = 'Trà xanh Shan Tuyết';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function problem(status: number, detail: string): Response {
  return new Response(
    JSON.stringify({ status, title: 'Error', detail, code: 'ERROR', traceId: 't' }),
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

function image(row: ImageRow) {
  return {
    id: row.id,
    assetId: `asset-${row.id}`,
    sortOrder: 0,
    altText: null,
    status: row.status,
    image: { url: `https://cdn.test/${row.id}.jpg`, altText: `Ảnh ${row.id}`, width: 1, height: 1 },
  };
}

function detailBody(rows: readonly ImageRow[]) {
  return {
    data: {
      id: PRODUCT_ID,
      name: PRODUCT_NAME,
      images: rows.map(image),
      variants: [],
      certifications: [],
    },
  };
}

interface MockOptions {
  rows?: ImageRow[];
  queueFails?: boolean;
  actionFails?: string;
}

function mockApi(options: MockOptions = {}) {
  const rows = options.rows ?? [
    { id: 'img-1', status: 'PENDING' },
    { id: 'img-2', status: 'PENDING' },
  ];

  const handle = (url: string, init?: RequestInit): Response => {
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = new URL(url, 'http://localhost').pathname;

    if (method === 'GET' && path.endsWith('/admin/product-images')) {
      if (options.queueFails === true) return problem(500, 'Nổ');
      const pending = rows.filter((row) => row.status === 'PENDING');
      return json({
        data: pending.map((row) => ({
          ...image(row),
          productId: PRODUCT_ID,
          productName: PRODUCT_NAME,
          productSlug: 'tra-xanh',
          vendorId: 'v-1',
          vendorName: 'HTX Suối Giàng',
          createdAt: '2026-11-01T00:00:00.000Z',
        })),
        meta: {
          page: 1,
          limit: 12,
          total: pending.length,
          totalPages: pending.length === 0 ? 0 : 1,
        },
      });
    }

    const decision = /\/admin\/product-images\/([^/]+)\/(approval|rejection)$/.exec(path);
    if (method === 'POST' && decision !== null) {
      if (options.actionFails !== undefined) return problem(409, options.actionFails);
      const target = rows.find((row) => row.id === decision[1]);
      if (target !== undefined)
        target.status = decision[2] === 'approval' ? 'PUBLISHED' : 'REJECTED';
      return json(detailBody(rows));
    }

    if (method === 'GET' && path.endsWith(`/admin/products/${PRODUCT_ID}`)) {
      return json(detailBody(rows));
    }

    throw new Error(`Unmocked ${method} ${url}`);
  };
  const fetchMock = vi.fn((url: string, init?: RequestInit) => Promise.resolve(handle(url, init)));

  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, rows };
}

function firstOf(elements: HTMLElement[]): HTMLElement {
  const [first] = elements;
  if (first === undefined) throw new Error('Expected at least one element');
  return first;
}

function postedPaths(fetchMock: ReturnType<typeof mockApi>['fetchMock']): string[] {
  return fetchMock.mock.calls
    .filter((call) => (call[1]?.method ?? 'GET').toUpperCase() === 'POST')
    .map((call) => new URL(call[0], 'http://localhost').pathname);
}

function wrap(ui: React.ReactNode, route: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AbilityProvider>
          <ToastProvider>{ui}</ToastProvider>
        </AbilityProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('vi');
  resetHttpClientForTests();
  setTokenProvider(() => 'token');
  useAuthStore.setState({
    status: 'authenticated',
    accessToken: 'token',
    user: makeUser({ id: 'admin-1', role: 'PLATFORM_ADMIN' }),
    sessionContext: makeSessionContext(),
  });
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe('Ảnh chờ duyệt tab', () => {
  it('lists the pending images from admin/product-images', async () => {
    const { fetchMock } = mockApi();
    wrap(<AdminProductsPage />, '/admin/products?tab=images');

    const list = await screen.findByRole('list', { name: 'Ảnh sản phẩm chờ duyệt' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('tab', { name: 'Ảnh chờ duyệt' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getAllByText('Chờ duyệt').length).toBeGreaterThan(0);
    // The product list is not fetched for this tab.
    expect(fetchMock.mock.calls.some((call) => call[0].includes('/admin/products?'))).toBe(false);
  });

  it('approves one image with POST …/approval and drops it from the queue', async () => {
    const { fetchMock } = mockApi();
    wrap(<AdminProductsPage />, '/admin/products?tab=images');
    await screen.findByRole('list', { name: 'Ảnh sản phẩm chờ duyệt' });

    fireEvent.click(firstOf(screen.getAllByRole('button', { name: /^Duyệt ảnh của/ })));

    await waitFor(() => {
      expect(screen.getAllByRole('listitem')).toHaveLength(1);
    });
    expect(postedPaths(fetchMock)).toEqual(['/api/v1/admin/product-images/img-1/approval']);
  });

  it('asks before rejecting, then POSTs …/rejection with no body', async () => {
    const { fetchMock } = mockApi();
    wrap(<AdminProductsPage />, '/admin/products?tab=images');
    await screen.findByRole('list', { name: 'Ảnh sản phẩm chờ duyệt' });

    fireEvent.click(firstOf(screen.getAllByRole('button', { name: /^Từ chối ảnh của/ })));
    expect(postedPaths(fetchMock)).toEqual([]);

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Từ chối ảnh' }));

    await waitFor(() => {
      expect(postedPaths(fetchMock)).toEqual(['/api/v1/admin/product-images/img-1/rejection']);
    });
    const call = fetchMock.mock.calls.find((c) => c[0].endsWith('/rejection'));
    expect(call?.[1]?.body).toBeUndefined();
    await waitFor(() => {
      expect(screen.getAllByRole('listitem')).toHaveLength(1);
    });
  });

  it('prints a 409 sentence word for word', async () => {
    mockApi({ actionFails: 'Ảnh đã được xử lý bởi người khác.' });
    wrap(<AdminProductsPage />, '/admin/products?tab=images');
    await screen.findByRole('list', { name: 'Ảnh sản phẩm chờ duyệt' });

    fireEvent.click(firstOf(screen.getAllByRole('button', { name: /^Duyệt ảnh của/ })));

    expect(await screen.findByRole('alert')).toHaveTextContent('Ảnh đã được xử lý bởi người khác.');
  });

  it('shows an empty state when nothing is waiting', async () => {
    mockApi({ rows: [] });
    wrap(<AdminProductsPage />, '/admin/products?tab=images');
    expect(await screen.findByText('Không có ảnh nào chờ duyệt')).toBeInTheDocument();
  });

  it('shows an error state with a retry', async () => {
    mockApi({ queueFails: true });
    wrap(<AdminProductsPage />, '/admin/products?tab=images');
    expect(await screen.findByText('Không tải được hàng chờ ảnh')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
  });
});

describe('product page image section', () => {
  it('labels every image and offers buttons only on pending ones', async () => {
    mockApi({
      rows: [
        { id: 'a', status: 'PENDING' },
        { id: 'b', status: 'PUBLISHED' },
        { id: 'c', status: 'REJECTED' },
      ],
    });
    wrap(<ProductImageReviewSection productId={PRODUCT_ID} />, '/admin/products/p-1');

    expect(await screen.findByText('Chờ duyệt')).toBeInTheDocument();
    expect(screen.getByText('Đã duyệt')).toBeInTheDocument();
    expect(screen.getByText('Bị từ chối')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Duyệt ảnh/ })).toHaveLength(1);
  });

  it('writes the detail cache from the approval response', async () => {
    mockApi({ rows: [{ id: 'a', status: 'PENDING' }] });
    wrap(<ProductImageReviewSection productId={PRODUCT_ID} />, '/admin/products/p-1');

    fireEvent.click(await screen.findByRole('button', { name: /^Duyệt ảnh/ }));

    expect(await screen.findByText('Đã duyệt')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Duyệt ảnh/ })).not.toBeInTheDocument();
  });
});
