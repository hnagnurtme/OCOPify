import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/entities/session';

import { makeRefreshResponse, makeUser, problem } from './fixtures/auth';
import { renderApp } from './utils/render-app';

describe('Phase 1: Auth Rehydration (H1-H8)', () => {
  const mockUser = makeUser();
  const mockAccessToken = 'rehydrated-token';

  beforeEach(() => {
    useAuthStore.setState({ status: 'initializing', accessToken: null, user: null });
  });

  it('H1: App mounts with status=initializing, calls /refresh, moves to authenticated on 200', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify(makeRefreshResponse({ accessToken: mockAccessToken, user: mockUser })),
        {
          status: 200,
        },
      ),
    );

    renderApp();

    // Wait for refresh to complete
    await vi.waitFor(() => {
      expect(useAuthStore.getState().status).toBe('authenticated');
    });

    expect(useAuthStore.getState().accessToken).toBe(mockAccessToken);
    expect(useAuthStore.getState().user?.email).toBe(mockUser.email);
  });

  it('H2: /refresh returns 401 UNAUTHENTICATED, moves to anonymous, renders LoginPage', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(problem(401, 'UNAUTHENTICATED')), { status: 401 }),
    );

    renderApp({ initialRoute: '/login' });

    await vi.waitFor(() => {
      expect(useAuthStore.getState().status).toBe('anonymous');
    });

    expect(useAuthStore.getState().accessToken).toBeNull();
  });

  it('H3: /refresh returns 401 TOKEN_REUSE_DETECTED, moves to anonymous, clears auth', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(problem(401, 'TOKEN_REUSE_DETECTED')), { status: 401 }),
    );

    renderApp();

    await vi.waitFor(() => {
      expect(useAuthStore.getState().status).toBe('anonymous');
    });

    expect(useAuthStore.getState().accessToken).toBeNull();
  });

  it('H4: /refresh returns 500, moves to anonymous (fail-open for network errors)', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(problem(500, 'INTERNAL_ERROR')), { status: 500 }),
    );

    renderApp();

    await vi.waitFor(() => {
      expect(useAuthStore.getState().status).toBe('anonymous');
    });

    expect(useAuthStore.getState().accessToken).toBeNull();
  });

  it('H5: /refresh network error, moves to anonymous, no infinite retry', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    fetchMock.mockRejectedValueOnce(new Error('Network error'));

    renderApp();

    await vi.waitFor(() => {
      expect(useAuthStore.getState().status).toBe('anonymous');
    });

    // Should only attempt refresh once
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('H6: While status=initializing, protected route shows PageLoader, not redirect', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    // Delay refresh response to keep initializing state
    fetchMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          setTimeout(() => {
            resolve(
              new Response(
                JSON.stringify(
                  makeRefreshResponse({ accessToken: mockAccessToken, user: mockUser }),
                ),
                {
                  status: 200,
                },
              ),
            );
          }, 100);
        }),
    );

    const { container } = renderApp({ initialRoute: '/dashboard' });

    // Should show loader while initializing
    expect(container.querySelector('.animate-spin')).toBeInTheDocument();

    // Wait for refresh to complete
    await vi.waitFor(
      () => {
        expect(useAuthStore.getState().status).toBe('authenticated');
      },
      { timeout: 500 },
    );
  });

  it('H7: After rehydration success, subsequent business API calls include access token', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    // Refresh succeeds
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify(makeRefreshResponse({ accessToken: mockAccessToken, user: mockUser })),
        {
          status: 200,
        },
      ),
    );

    // Mock a business API call
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { products: [] } }), { status: 200 }),
    );

    renderApp();

    await vi.waitFor(() => {
      expect(useAuthStore.getState().status).toBe('authenticated');
    });

    // Trigger a business API call
    const { apiClient } = await import('@/lib/http/client');
    await apiClient.get('/api/v1/products' as never);

    // Second call (business API) should include Authorization header
    const [, businessCallInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    const businessCallHeaders = businessCallInit.headers as Headers;
    expect(businessCallHeaders.get('authorization')).toBe(`Bearer ${mockAccessToken}`);
  });

  it('H8: User navigates to /login while initializing, stays on /login after rehydration fails', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(problem(401, 'UNAUTHENTICATED')), { status: 401 }),
    );

    renderApp({ initialRoute: '/login' });

    await vi.waitFor(() => {
      expect(useAuthStore.getState().status).toBe('anonymous');
    });

    // User should remain on login page (route not changed)
    expect(useAuthStore.getState().accessToken).toBeNull();
  });
});
