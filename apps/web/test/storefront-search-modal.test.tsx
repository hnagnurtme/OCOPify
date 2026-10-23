import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { StorefrontSearchModal } from '@/features/home/components/search/storefront-search-modal';

describe('StorefrontSearchModal', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });

    const fetchMock = vi.fn((url: string) => {
      const u = url;

      if (u.includes('/api/v1/products')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [
                {
                  id: 'p-1',
                  slug: 'tra-shan-tuyet',
                  name: 'Trà Shan Tuyết Suối Giàng',
                  priceMinor: 289000,
                  ocopStarRating: 5,
                  thumbnail: { url: 'https://cdn.example.com/tra.jpg', altText: 'Trà' },
                  origin: { provinceName: 'Yên Bái' },
                  vendor: { displayName: 'HTX Suối Giàng' },
                },
              ],
              meta: { page: 1, limit: 6, total: 1, totalPages: 1 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      return Promise.resolve(
        new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    vi.stubGlobal('fetch', fetchMock);
  });

  it('renders search modal and shows products when typing', async () => {
    const handleClose = vi.fn();
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <StorefrontSearchModal isOpen={true} onClose={handleClose} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const input = screen.getByPlaceholderText(/Tìm đặc sản OCOP/i);
    expect(input).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'Trà Shan' } });

    await waitFor(() => {
      expect(screen.getByText('Trà Shan Tuyết Suối Giàng')).toBeInTheDocument();
    });

    expect(screen.getByText('HTX Suối Giàng')).toBeInTheDocument();
    expect(screen.getByText('Yên Bái')).toBeInTheDocument();
    expect(screen.getByText('★ 5 Sao')).toBeInTheDocument();
  });
});
