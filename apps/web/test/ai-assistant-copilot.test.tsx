import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/entities/session';
import {
  AiAssistantPage,
  AiCopilotDrawer,
  EntityCard,
  VendorAiPackageModal,
} from '@/features/ai-assistant';
import type { AiCard, VendorAiQuotaDetails } from '@/features/ai-assistant';
import { ToastContext } from '@/shared/ui/use-toast';

function renderWithClient(ui: React.ReactElement, initialPath = '/') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ToastContext.Provider
        value={{
          toasts: [],
          showToast: vi.fn(),
          removeToast: vi.fn(),
        }}
      >
        <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
      </ToastContext.Provider>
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

  describe('moving the launcher', () => {
    const KEY = 'ocopify:ai-launcher-offset';
    const OPEN = /mở aipify|open aipify/i;

    beforeEach(() => {
      window.localStorage.removeItem(KEY);
      // jsdom has neither pointer capture nor pointer coordinates.
      HTMLElement.prototype.setPointerCapture = vi.fn();
      vi.stubGlobal('PointerEvent', MouseEvent);
      vi.mocked(fetch).mockResolvedValue(
        Response.json({
          data: { enabled: true, roles: [], currentPersona: 'ADMIN_COPILOT', suggestedPrompts: [] },
        }),
      );
    });

    const drag = (button: HTMLElement, dx: number, dy: number) => {
      fireEvent.pointerDown(button, { button: 0, clientX: 900, clientY: 700 });
      fireEvent.pointerMove(button, { clientX: 900 + dx, clientY: 700 + dy });
      fireEvent.pointerUp(button, { clientX: 900 + dx, clientY: 700 + dy });
      fireEvent.click(button, { detail: 1 });
    };

    it('remembers where it was dragged and does not open', async () => {
      renderWithClient(<AiCopilotDrawer />);
      const button = await screen.findByRole('button', { name: OPEN });

      drag(button, -100, -50);

      expect(button).toHaveStyle({ right: '124px', bottom: '74px' });
      expect(JSON.parse(window.localStorage.getItem(KEY) ?? '')).toEqual({
        right: 124,
        bottom: 74,
      });
    });

    it('opens on a press that barely moves', async () => {
      renderWithClient(<AiCopilotDrawer />);

      drag(await screen.findByRole('button', { name: OPEN }), 2, 1);

      expect(screen.queryByRole('button', { name: OPEN })).not.toBeInTheDocument();
    });

    it('stays on screen however far it is dragged or whatever was stored', async () => {
      window.localStorage.setItem(KEY, JSON.stringify({ right: 99999, bottom: -500 }));
      renderWithClient(<AiCopilotDrawer />);
      const button = await screen.findByRole('button', { name: OPEN });

      expect(button).toHaveStyle({
        right: `${String(window.innerWidth - 64)}px`,
        bottom: '8px',
      });
    });

    it('moves with the arrow keys', async () => {
      renderWithClient(<AiCopilotDrawer />);
      const button = await screen.findByRole('button', { name: OPEN });

      fireEvent.keyDown(button, { key: 'ArrowUp' });

      expect(button).toHaveStyle({ right: '24px', bottom: '48px' });
    });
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

  it('displays vendor quota badge and remaining credits on /vendor/ai-assistant', async () => {
    vi.mocked(fetch).mockImplementation((input) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof Request
            ? input.url
            : input instanceof URL
              ? input.toString()
              : '';
      if (url.includes('/api/v1/ai-assistant/vendor-quota')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                quota: {
                  vendorId: 'v-test-1',
                  totalCreditsGranted: 10,
                  totalCreditsUsed: 3,
                  remainingCredits: 7,
                  activePackage: 'FREE_STARTER',
                },
                availablePackages: [
                  {
                    planCode: 'AI_PACK_30',
                    name: 'Gói Khởi Động',
                    credits: 30,
                    priceMinor: 49000,
                    currencyCode: 'VND',
                    badge: null,
                  },
                  {
                    planCode: 'AI_PACK_100',
                    name: 'Gói Tiêu Chuẩn',
                    credits: 100,
                    priceMinor: 129000,
                    currencyCode: 'VND',
                    badge: 'Phổ biến nhất',
                  },
                ],
                paymentDetails: {
                  bankName: 'MBBank',
                  accountNumber: '090123456789',
                  accountHolder: 'CONG TY CO PHAN OCOPIFY VIET NAM',
                },
                recentPurchases: [],
              },
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(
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
    });

    renderWithClient(<AiAssistantPage persona="VENDOR_STRATEGIST" />, '/vendor/ai-assistant');

    expect(await screen.findByText('AI: 7 lượt')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /mua thêm lượt/i })).toBeInTheDocument();
  });

  it('locks composer and shows warning banner when vendor quota is exhausted (0 credits)', async () => {
    vi.mocked(fetch).mockImplementation((input) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof Request
            ? input.url
            : input instanceof URL
              ? input.toString()
              : '';
      if (url.includes('/api/v1/ai-assistant/vendor-quota')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                quota: {
                  vendorId: 'v-test-2',
                  totalCreditsGranted: 10,
                  totalCreditsUsed: 10,
                  remainingCredits: 0,
                  activePackage: 'FREE_STARTER',
                },
                availablePackages: [],
                paymentDetails: {
                  bankName: 'MBBank',
                  accountNumber: '090123456789',
                  accountHolder: 'CONG TY CO PHAN OCOPIFY VIET NAM',
                },
                recentPurchases: [],
              },
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ data: { enabled: true } }), { status: 200 }),
      );
    });

    renderWithClient(<AiAssistantPage persona="VENDOR_STRATEGIST" />, '/vendor/ai-assistant');

    expect(await screen.findByText('AI: 0 lượt')).toBeInTheDocument();
    expect(
      screen.getByText(
        /gian hàng của bạn đã dùng hết lượt ai. vui lòng mua thêm gói lượt để tiếp tục phân tích doanh số./i,
      ),
    ).toBeInTheDocument();

    const textarea = screen.getByPlaceholderText(
      /gian hàng đã hết lượt ai. vui lòng nạp thêm để tiếp tục./i,
    );
    expect(textarea).toBeDisabled();
  });

  it('renders VendorAiPackageModal with plan cards and direct payment buttons', () => {
    const mockQuotaDetails: VendorAiQuotaDetails = {
      quota: {
        currentPlanCode: 'FREE_STARTER',
        totalGrantedCredits: 10,
        usedCredits: 10,
        remainingCredits: 0,
      },
      packages: [
        {
          planCode: 'AI_PACK_30',
          name: 'Gói Cơ Bản',
          description: 'Phù hợp trải nghiệm',
          creditsAdded: 30,
          priceMinor: 49000,
          currencyCode: 'VND',
        },
        {
          planCode: 'AI_PACK_100',
          name: 'Gói Tiêu Chuẩn',
          description: 'Dành cho gian hàng kinh doanh thường xuyên',
          creditsAdded: 100,
          priceMinor: 129000,
          currencyCode: 'VND',
          highlight: 'PHỔ BIẾN NHẤT',
        },
        {
          planCode: 'AI_PACK_300',
          name: 'Gói Tăng Trưởng',
          description: 'Tối ưu chi phí',
          creditsAdded: 300,
          priceMinor: 299000,
          currencyCode: 'VND',
          highlight: 'TIẾT KIỆM NHẤT',
        },
      ],
      bankAccount: {
        bankName: 'MBBank (Ngân hàng Quân Đội)',
        bankCode: 'MB',
        accountNumber: '090123456789',
        accountHolder: 'CONG TY CO PHAN OCOPIFY VIET NAM',
      },
      recentPurchases: [],
    };

    renderWithClient(
      <VendorAiPackageModal isOpen={true} onClose={vi.fn()} quotaDetails={mockQuotaDetails} />,
    );

    expect(screen.getByText('Mua thêm lượt hỏi AI')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Gói Cơ Bản' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Gói Tiêu Chuẩn' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Gói Tăng Trưởng' })).toBeInTheDocument();
    expect(screen.getByText('PHỔ BIẾN NHẤT')).toBeInTheDocument();
    expect(screen.getByText('TIẾT KIỆM NHẤT')).toBeInTheDocument();
    expect(screen.getByText('+30 lượt hỏi AIPify vào tài khoản')).toBeInTheDocument();
    expect(screen.getByText('+100 lượt hỏi AIPify vào tài khoản')).toBeInTheDocument();
    expect(screen.getByText('+300 lượt hỏi AIPify vào tài khoản')).toBeInTheDocument();
    expect(screen.getByText('Tiết kiệm ~20% chi phí (~1.290 đ / lượt)')).toBeInTheDocument();
    expect(screen.getByText('Tiết kiệm ~40% chi phí (chỉ ~997 đ / lượt)')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /thanh toán ngay/i })).toHaveLength(3);
  });
});
