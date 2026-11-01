import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { AdminReviewsPage } from '@/features/admin-reviews';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import { ToastProvider } from '@/shared/ui';

import { makeSessionContext, makeUser } from './fixtures/auth';

/*
 * Lane admin-moderation, step 4.6a: `/admin/reviews` as post-moderation (Q38,
 * DR-0042 §6). Checked here: the four tiles from `GET …/stats`, the list with
 * `aria-current` on the open review, the detail panel, the two decisions —
 * "Ẩn đánh giá" with a required reason and "Hiện lại" behind a confirmation —
 * and the filters reaching the query string. Nothing of Figma's AI flagging is
 * drawn (Lệch #37).
 */

const VENDOR_ID = 'c0ffee12-3456-7890-abcd-ef0123456789';

interface Row {
  id: string;
  reviewerName: string;
  rating: number;
  content: string;
  status: 'APPROVED' | 'HIDDEN';
  productName: string;
  moderationReason: string | null;
  moderatedAt: string | null;
  moderatedByName: string | null;
  media: { type: 'IMAGE'; url: string }[];
}

function makeRow(overrides: Partial<Row> = {}): Row {
  return {
    id: 'review-1',
    reviewerName: 'Nguyễn Hoàng Minh',
    rating: 1,
    content: 'Gọi số 0912 345 678 để mua rẻ hơn.',
    status: 'APPROVED',
    productName: 'Trà Ô Long Cầu Đất 200g',
    moderationReason: null,
    moderatedAt: null,
    moderatedByName: null,
    media: [{ type: 'IMAGE', url: 'https://cdn.ocopify.test/r1.jpg' }],
    ...overrides,
  };
}

function toWire(row: Row) {
  return {
    id: row.id,
    reviewerName: row.reviewerName,
    reviewerAvatarUrl: null,
    rating: row.rating,
    content: row.content,
    media: row.media,
    variantName: 'Hộp thiếc 200g',
    isVerifiedPurchase: true,
    helpfulCount: 0,
    vendorReply: null,
    vendorReplyAt: null,
    createdAt: '2026-09-30T14:42:00.000Z',
    updatedAt: '2026-09-30T14:42:00.000Z',
    status: row.status,
    moderationReason: row.moderationReason,
    moderatedAt: row.moderatedAt,
    moderatedByName: row.moderatedByName,
    product: { id: `product-${row.id}`, name: row.productName, slug: `slug-${row.id}` },
    vendor: { id: VENDOR_ID, name: 'HTX Chè Cầu Đất', slug: 'htx-che-cau-dat' },
  };
}

const stats = {
  totalCount: 1245,
  hiddenCount: 9,
  hiddenLast7DaysCount: 2,
  newLast7DaysCount: 32,
  newWithMediaLast7DaysCount: 11,
  lowRatingLast7DaysCount: 4,
  averageRating: 4.6,
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function mockApi(rows: readonly Row[]) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    await Promise.resolve();
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = new URL(url, 'http://localhost').pathname;

    if (path.endsWith('/admin/reviews/stats')) return json({ data: stats });
    if (path.endsWith('/hiding')) {
      const id = path.split('/').at(-2) ?? '';
      const row = rows.find((candidate) => candidate.id === id) ?? makeRow();
      const next =
        method === 'POST'
          ? {
              ...row,
              status: 'HIDDEN' as const,
              moderationReason: 'x',
              moderatedAt: '2026-11-01T03:00:00.000Z',
              moderatedByName: 'Quản trị viên',
            }
          : { ...row, status: 'APPROVED' as const };
      return json({ data: toWire(next) });
    }
    if (path.endsWith('/admin/reviews')) {
      return json({
        data: rows.map(toWire),
        meta: { page: 1, limit: 20, total: rows.length, totalPages: rows.length === 0 ? 0 : 1 },
      });
    }
    throw new Error(`Unmocked ${method} ${url}`);
  });

  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock };
}

function renderPage(route = '/admin/reviews') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AbilityProvider>
          <ToastProvider>
            <AdminReviewsPage />
          </ToastProvider>
        </AbilityProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function hidingCalls(fetchMock: ReturnType<typeof mockApi>['fetchMock']) {
  return fetchMock.mock.calls
    .filter(([url]) => url.includes('/hiding'))
    .map(([url, init]) => ({ url, method: (init?.method ?? 'GET').toUpperCase(), init }));
}

function listCalls(fetchMock: ReturnType<typeof mockApi>['fetchMock']) {
  return fetchMock.mock.calls
    .map(([url]) => new URL(url, 'http://localhost'))
    .filter((url) => url.pathname.endsWith('/admin/reviews'));
}

const second = makeRow({
  id: 'review-2',
  reviewerName: 'Trần Thu Hà',
  rating: 5,
  content: 'Trà thơm, đóng gói cẩn thận.',
  productName: 'Mật ong bạc hà Mèo Vạc',
  media: [],
});

describe('admin-moderation — /admin/reviews, post-moderation (Q38)', () => {
  beforeEach(() => {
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
    vi.unstubAllGlobals();
  });

  it('shows the four tiles from the stats endpoint and no AI flag band', async () => {
    mockApi([makeRow()]);
    renderPage();

    expect(screen.getByRole('heading', { name: 'Chỉ số đánh giá' })).toBeInTheDocument();
    expect(await screen.findByText('32')).toBeInTheDocument();
    expect(screen.getByText('11 đánh giá có ảnh')).toBeInTheDocument();
    expect(screen.getByText('Đánh giá 1–2 sao 7 ngày')).toBeInTheDocument();
    expect(screen.getByText('9')).toBeInTheDocument();
    expect(screen.getByText('Điểm trung bình đang hiển thị: 4,6/5')).toBeInTheDocument();
    expect(screen.queryByText(/Gắn cờ tự động/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Phê duyệt/)).not.toBeInTheDocument();
  });

  it('opens the first review by default and marks it with aria-current', async () => {
    mockApi([makeRow(), second]);
    renderPage();

    const list = await screen.findByRole('list', { name: 'Danh sách đánh giá' });
    const links = within(list).getAllByRole('link');
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute('aria-current', 'true');
    expect(links[1]).not.toHaveAttribute('aria-current');

    const detail = screen.getByRole('region', { name: 'Trà Ô Long Cầu Đất 200g' });
    expect(within(detail).getByText('Gọi số 0912 345 678 để mua rẻ hơn.')).toBeInTheDocument();
    expect(within(detail).getByText('Đã mua hàng')).toBeInTheDocument();
    expect(within(detail).getByRole('img', { name: /Ảnh 1 của đánh giá/ })).toBeInTheDocument();
    expect(within(detail).getByRole('button', { name: 'Ẩn đánh giá' })).toBeInTheDocument();
  });

  it('moves the selection when another review is picked', async () => {
    mockApi([makeRow(), second]);
    renderPage();

    const list = await screen.findByRole('list', { name: 'Danh sách đánh giá' });
    fireEvent.click(within(list).getAllByRole('link')[1]!);

    expect(
      await screen.findByRole('region', { name: 'Mật ong bạc hà Mèo Vạc' }),
    ).toBeInTheDocument();
    const links = within(list).getAllByRole('link');
    expect(links[1]).toHaveAttribute('aria-current', 'true');
    expect(links[0]).not.toHaveAttribute('aria-current');
  });

  it('requires a reason before hiding, then sends it to POST …/hiding', async () => {
    const { fetchMock } = mockApi([makeRow()]);
    renderPage();
    await screen.findByRole('region', { name: 'Trà Ô Long Cầu Đất 200g' });

    fireEvent.click(screen.getByRole('button', { name: 'Ẩn đánh giá' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ẩn đánh giá' });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận ẩn' }));
    expect(
      await within(dialog).findByText('Chọn ít nhất một lý do hoặc ghi chú lý do ẩn.'),
    ).toBeInTheDocument();
    expect(hidingCalls(fetchMock)).toHaveLength(0);

    fireEvent.click(within(dialog).getByLabelText('Thông tin liên hệ ngoài nền tảng'));
    fireEvent.change(within(dialog).getByLabelText('Ghi chú thêm'), {
      target: { value: 'Số điện thoại trong nội dung.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận ẩn' }));

    await waitFor(() => {
      expect(hidingCalls(fetchMock)).toHaveLength(1);
    });
    const [call] = hidingCalls(fetchMock);
    expect(call?.url).toContain('/admin/reviews/review-1/hiding');
    expect(call?.method).toBe('POST');
    const body = call?.init?.body;
    expect(JSON.parse(typeof body === 'string' ? body : '')).toEqual({
      reason: 'Thông tin liên hệ ngoài nền tảng. Số điện thoại trong nội dung.',
    });
    expect(await screen.findByText('Đã ẩn đánh giá của Nguyễn Hoàng Minh.')).toBeInTheDocument();
  });

  it('shows who hid a review and why, and restores it through DELETE …/hiding', async () => {
    const hidden = makeRow({
      status: 'HIDDEN',
      moderationReason: 'Spam hoặc nội dung không liên quan',
      moderatedAt: '2026-11-01T03:00:00.000Z',
      moderatedByName: 'Lê Quản Trị',
    });
    const { fetchMock } = mockApi([hidden]);
    renderPage();

    const detail = await screen.findByRole('region', { name: 'Trà Ô Long Cầu Đất 200g' });
    expect(within(detail).getByText(/Đã ẩn bởi Lê Quản Trị/)).toBeInTheDocument();
    expect(
      within(detail).getByText('Lý do: Spam hoặc nội dung không liên quan'),
    ).toBeInTheDocument();

    fireEvent.click(within(detail).getByRole('button', { name: 'Hiện lại' }));
    const dialog = await screen.findByRole('dialog', { name: 'Hiện lại đánh giá' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hiện lại' }));

    await waitFor(() => {
      expect(hidingCalls(fetchMock)).toHaveLength(1);
    });
    const [call] = hidingCalls(fetchMock);
    expect(call?.url).toContain('/admin/reviews/review-1/hiding');
    expect(call?.method).toBe('DELETE');
    expect(
      await screen.findByText('Đã hiện lại đánh giá của Nguyễn Hoàng Minh.'),
    ).toBeInTheDocument();
  });

  it('sends the status and star filters to the list endpoint', async () => {
    const { fetchMock } = mockApi([makeRow()]);
    renderPage();
    await screen.findByRole('list', { name: 'Danh sách đánh giá' });

    fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'HIDDEN' } });
    fireEvent.change(screen.getByLabelText('Số sao'), { target: { value: '1' } });

    await waitFor(() => {
      const last = listCalls(fetchMock).at(-1);
      expect(last?.searchParams.get('status')).toBe('HIDDEN');
      expect(last?.searchParams.get('rating')).toBe('1');
    });
  });

  it('narrows to one shop from the detail panel and can clear it', async () => {
    const { fetchMock } = mockApi([makeRow()]);
    renderPage();
    const detail = await screen.findByRole('region', { name: 'Trà Ô Long Cầu Đất 200g' });

    fireEvent.click(
      within(detail).getByRole('link', { name: 'Xem các đánh giá khác của HTX Chè Cầu Đất' }),
    );

    await waitFor(() => {
      expect(listCalls(fetchMock).at(-1)?.searchParams.get('vendorId')).toBe(VENDOR_ID);
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Bỏ lọc gian hàng' }));
    await waitFor(() => {
      expect(listCalls(fetchMock).at(-1)?.searchParams.get('vendorId')).toBeNull();
    });
  });

  it('says so when nothing has been written yet', async () => {
    mockApi([]);
    renderPage();

    expect(await screen.findByText('Chưa có đánh giá nào')).toBeInTheDocument();
  });
});
