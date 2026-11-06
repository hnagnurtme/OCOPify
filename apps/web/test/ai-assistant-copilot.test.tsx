import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/entities/session';
import { AiAssistantPage, AiCopilotDrawer, EntityCard } from '@/features/ai-assistant';
import type { AiCard } from '@/features/ai-assistant';

function renderWithClient(ui: React.ReactElement, initialPath = '/') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AI Copilot Drawer & Entity Cards', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'anonymous', accessToken: null, user: null });
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders launcher button when AI Assistant status is enabled', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            enabled: true,
            roles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'ADMIN'],
            currentPersona: 'CUSTOMER_CONCIERGE',
            suggestedPrompts: [],
          },
        }),
        { status: 200 },
      ),
    );

    renderWithClient(<AiCopilotDrawer />);

    const button = await screen.findByRole('button', { name: /mở aipify|open aipify/i });
    expect(button).toBeInTheDocument();
    expect(button.querySelector('img')).toHaveAttribute('src', '/logo-ocopify-emblem.svg');
  });

  it('renders nothing when AI Assistant is disabled by killswitch', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            enabled: false,
            roles: [],
            currentPersona: 'CUSTOMER_CONCIERGE',
            suggestedPrompts: [],
          },
        }),
        { status: 200 },
      ),
    );

    const { container } = renderWithClient(<AiCopilotDrawer />);

    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: /mở aipify|open aipify/i }),
      ).not.toBeInTheDocument();
    });
    expect(container).toBeEmptyDOMElement();
  });

  it('opens panel and renders AIPify empty state on storefront', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            enabled: true,
            roles: ['PUBLIC', 'CUSTOMER'],
            currentPersona: 'CUSTOMER_CONCIERGE',
            suggestedPrompts: [],
          },
        }),
        { status: 200 },
      ),
    );

    renderWithClient(<AiCopilotDrawer />, '/');

    const button = await screen.findByRole('button', { name: /mở aipify|open aipify/i });
    fireEvent.click(button);

    expect(screen.getByRole('region', { name: /aipify/i })).toBeInTheDocument();
    expect(screen.getByText(/xin chào! tôi là aipify|hello! i am aipify/i)).toBeInTheDocument();
  });

  it('renders ProductCard with stars, price, vendor name, thumbnail image, and direct link', () => {
    const productCard: AiCard = {
      type: 'PRODUCT_CARD',
      title: 'Mật ong hoa rừng Điện Biên',
      data: {
        slug: 'mat-ong-hoa-rung-dien-bien',
        starRating: 4,
        priceMinor: 250000,
        vendorName: 'HTX Nông nghiệp Điện Biên',
        thumbnailUrl: 'https://images.example.com/mat-ong.jpg',
      },
    };

    render(
      <MemoryRouter>
        <EntityCard card={productCard} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Mật ong hoa rừng Điện Biên')).toBeInTheDocument();
    expect(screen.getByText('4★')).toBeInTheDocument();
    expect(screen.getByText('HTX Nông nghiệp Điện Biên')).toBeInTheDocument();
    expect(screen.getByText(/250.000/)).toBeInTheDocument();

    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/products/mat-ong-hoa-rung-dien-bien');
    expect(link).toHaveAttribute('target', '_blank');

    const image = screen.getByRole('img', { name: 'Mật ong hoa rừng Điện Biên' });
    expect(image).toHaveAttribute('src', 'https://images.example.com/mat-ong.jpg');
  });

  it('renders KpiCard with trend indicator and value', () => {
    const kpiCard: AiCard = {
      type: 'KPI_CARD',
      title: 'Doanh thu hôm nay',
      data: {
        value: '12.500.000 ₫',
        trend: 'up',
        note: 'Tăng 18% so với tuần trước',
      },
    };

    render(<EntityCard card={kpiCard} />);

    expect(screen.getByText('Doanh thu hôm nay')).toBeInTheDocument();
    expect(screen.getByText('12.500.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('Tăng')).toBeInTheDocument();
    expect(screen.getByText('Tăng 18% so với tuần trước')).toBeInTheDocument();
  });

  it('renders ApplicationCard with status and level', () => {
    const appCard: AiCard = {
      type: 'APPLICATION_CARD',
      title: 'HTX Trà Bản Liền',
      data: {
        id: 'app-999',
        ocopLevel: 4,
        status: 'SUBMITTED',
      },
    };

    render(
      <MemoryRouter>
        <EntityCard card={appCard} />
      </MemoryRouter>,
    );

    expect(screen.getByText('HTX Trà Bản Liền')).toBeInTheDocument();
    expect(screen.getByText(/cấp độ ocop đề xuất: 4 sao/i)).toBeInTheDocument();
    expect(screen.getByText('SUBMITTED')).toBeInTheDocument();
  });

  it('renders Vendor Strategist full page on /vendor/ai-assistant with clean UI', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            enabled: true,
            roles: ['VENDOR_ADMIN'],
            currentPersona: 'VENDOR_STRATEGIST',
            suggestedPrompts: [],
          },
        }),
        { status: 200 },
      ),
    );

    renderWithClient(<AiAssistantPage persona="VENDOR_STRATEGIST" />, '/vendor/ai-assistant');

    expect(await screen.findByRole('heading', { level: 1, name: /aipify/i })).toBeInTheDocument();
    expect(screen.getByText('Báo cáo doanh số 7 ngày qua')).toBeInTheDocument();
    expect(screen.getByText('Top sản phẩm bán chạy nhất')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/nhắn tin cho aipify/i)).toBeInTheDocument();
  });

  it('renders Admin Copilot full page on /admin/ai-assistant with clean UI', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            enabled: true,
            roles: ['PLATFORM_ADMIN'],
            currentPersona: 'ADMIN_COPILOT',
            suggestedPrompts: [],
          },
        }),
        { status: 200 },
      ),
    );

    renderWithClient(<AiAssistantPage persona="ADMIN_COPILOT" />, '/admin/ai-assistant');

    expect(await screen.findByRole('heading', { level: 1, name: /aipify/i })).toBeInTheDocument();
    expect(screen.getByText('Tổng quan GMV hôm nay')).toBeInTheDocument();
    expect(screen.getByText('Số dư quỹ tạm giữ (Escrow)')).toBeInTheDocument();
    expect(screen.getByText('Hồ sơ HTX chờ duyệt')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/nhắn tin cho aipify/i)).toBeInTheDocument();
  });
});
