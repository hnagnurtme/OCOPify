import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useApplications } from '@/features/compliance-review/api/use-applications';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';

/**
 * The admin queue's response has `meta` beside `data`, not inside it.
 *
 * `TransformInterceptor` recognises a handler returning `{ items, meta }` and
 * flattens it to `{ data: items, meta }`. The OpenAPI declaration said
 * `{ data: { items, meta } }`, so the generated contract type-checked a page
 * that then read `data.meta.page` off an array and threw "Cannot read
 * properties of undefined (reading 'page')" on first paint. Types alone cannot
 * catch that — the shape is asserted by hand, so it is asserted in a test.
 */
describe('useApplications', () => {
  function makeWrapper() {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return function Wrapper({ children }: { children: React.ReactNode }) {
      return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    };
  }

  beforeEach(() => {
    resetHttpClientForTests();
    setTokenProvider(() => 'token');
  });

  it('reads the rows from `data` and the page count from the sibling `meta`', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (!url.includes('/admin/vendor-applications')) {
          throw new Error(`Unmocked fetch call to ${url}`);
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [{ id: 'app-1', legalName: 'HTX Trà Shan Tuyết' }],
              meta: { page: 2, limit: 20, total: 41, totalPages: 3 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }),
    );

    const { result } = renderHook(() => useApplications({ page: 2, limit: 20 }), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.data?.items).toHaveLength(1);
    expect(result.current.data?.items[0]?.legalName).toBe('HTX Trà Shan Tuyết');
    // The four numbers the Pagination footer reads. Before the fix, `meta` was
    // `undefined` here and the page crashed rather than rendering empty.
    expect(result.current.data?.meta).toEqual({ page: 2, limit: 20, total: 41, totalPages: 3 });
  });

  it('passes the date range and the overdue flag to the server', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({ data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(
      () =>
        useApplications({
          page: 1,
          limit: 20,
          submittedFrom: '2026-10-01',
          submittedTo: '2026-10-16',
          overdueOnly: true,
        }),
      { wrapper: makeWrapper() },
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    const [firstCall] = fetchMock.mock.calls;
    const requested = String(firstCall);
    expect(requested).toContain('submittedFrom=2026-10-01');
    expect(requested).toContain('submittedTo=2026-10-16');
    expect(requested).toContain('overdueOnly=true');
  });
});
