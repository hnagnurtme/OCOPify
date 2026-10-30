import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/entities/session';
import { HeaderNotificationDropdown } from '@/features/home/components/layout/header-notification-dropdown';
import { ProfileNotificationsPage } from '@/features/profile/pages/profile-notifications-page';
import type { UserNotificationItem } from '@/features/profile/types';
import { ToastProvider } from '@/shared/ui';

const mockMarkReadMutate = vi.fn();
const mockMarkAllReadMutate = vi.fn();

const mockNotifications: UserNotificationItem[] = [
  {
    id: 'notif-order-delivered',
    category: 'ORDER',
    title: 'Giao hàng thành công đơn #OCOP-20261031-123456-P1',
    content:
      'Kiện hàng #OCOP-20261031-123456-P1 đã được giao thành công. Vui lòng kiểm tra sản phẩm trong vòng 72 giờ trước khi hệ thống tự động tất toán cho cửa hàng.',
    createdAt: '10:30 31/10/2026',
    isRead: false,
    actionType: 'VIEW_ORDER',
    actionLink: '/orders/OCOP-20261031-123456',
  },
  {
    id: 'notif-order-refunded',
    category: 'ORDER',
    title: 'Hoàn tiền thành công đơn #OCOP-20261031-654321-P1',
    content:
      'Yêu cầu hoàn tiền 250.000₫ cho đơn hàng #OCOP-20261031-654321-P1 đã được xử lý thành công.',
    createdAt: '09:15 31/10/2026',
    isRead: false,
    actionType: 'VIEW_ORDER',
    actionLink: '/orders/OCOP-20261031-654321',
  },
  {
    id: 'notif-system-read',
    category: 'SYSTEM',
    title: 'Chào mừng bạn đến với nông sản chuẩn OCOPify',
    content: 'Mọi đơn hàng trên OCOPify đều được đảm bảo thanh toán an toàn trong 72 giờ.',
    createdAt: '08:00 30/10/2026',
    isRead: true,
    actionType: 'EXPLORE_VENDOR',
    actionLink: '/catalog',
  },
];

vi.mock('@/features/profile', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useUnreadNotificationCount: () => ({
      data: { unreadCount: 2 },
      isLoading: false,
    }),
    useUserNotifications: () => ({
      data: mockNotifications,
      isLoading: false,
    }),
    useMarkNotificationRead: () => ({
      mutate: mockMarkReadMutate,
      isPending: false,
    }),
    useMarkAllNotificationsRead: () => ({
      mutate: mockMarkAllReadMutate,
      isPending: false,
    }),
  };
});

vi.mock('@/features/profile/api', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useUnreadNotificationCount: () => ({
      data: { unreadCount: 2 },
      isLoading: false,
    }),
    useUserNotifications: () => ({
      data: mockNotifications,
      isLoading: false,
    }),
    useMarkNotificationRead: () => ({
      mutate: mockMarkReadMutate,
      isPending: false,
    }),
    useMarkAllNotificationsRead: () => ({
      mutate: mockMarkAllReadMutate,
      isPending: false,
    }),
  };
});

describe('HeaderNotificationDropdown & ProfileNotificationsPage (TDD)', () => {
  beforeEach(() => {
    mockMarkReadMutate.mockReset();
    mockMarkAllReadMutate.mockReset();
    useAuthStore.setState({
      status: 'authenticated',
      accessToken: 'fake-jwt-token',
      user: {
        id: 'user-1',
        email: 'buyer@ocopify.vn',
        fullName: 'Nguyễn Văn A',
        role: 'CUSTOMER',
      },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('hiển thị chấm đỏ đếm số lượng thông báo chưa đọc trên Header Bell', () => {
    render(
      <MemoryRouter>
        <HeaderNotificationDropdown />
      </MemoryRouter>,
    );

    const badge = screen.getByTestId('header-notification-badge');
    expect(badge.textContent).toBe('2');
  });

  it('mở dropdown xem nhanh khi click vào chuông và đánh dấu đã đọc khi click vào thông báo', () => {
    render(
      <MemoryRouter>
        <HeaderNotificationDropdown />
      </MemoryRouter>,
    );

    const bellBtn = screen.getByTestId('header-notification-bell');
    fireEvent.click(bellBtn);

    const dropdown = screen.getByTestId('header-notification-dropdown');
    expect(dropdown).toBeDefined();

    // Hiển thị thông báo nhắc kiểm tra 72h và thông báo hoàn tiền
    expect(
      screen.getByText(/trong vòng 72 giờ trước khi hệ thống tự động tất toán/i),
    ).toBeDefined();
    expect(screen.getByText(/Hoàn tiền thành công đơn #OCOP-20261031-654321-P1/i)).toBeDefined();

    // Click vào thông báo chưa đọc sẽ gọi markAsRead
    const itemBtn = screen.getByTestId('header-notification-item-notif-order-delivered');
    fireEvent.click(itemBtn);

    expect(mockMarkReadMutate).toHaveBeenCalledWith('notif-order-delivered');
  });

  it('gọi markAllAsRead khi bấm Đánh dấu đã đọc tất cả trên dropdown Header', () => {
    render(
      <MemoryRouter>
        <HeaderNotificationDropdown />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTestId('header-notification-bell'));
    const markAllBtn = screen.getByTestId('header-mark-all-read-btn');
    fireEvent.click(markAllBtn);

    expect(mockMarkAllReadMutate).toHaveBeenCalledTimes(1);
  });

  it('hiển thị nút Đánh dấu đã đọc tất cả và danh sách thông báo trên trang ProfileNotificationsPage', () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <ProfileNotificationsPage />
        </ToastProvider>
      </MemoryRouter>,
    );

    const markAllBtn = screen.getByTestId('profile-mark-all-read-btn');
    expect(markAllBtn).toBeDefined();

    fireEvent.click(markAllBtn);
    expect(mockMarkAllReadMutate).toHaveBeenCalledTimes(1);

    const unreadDot = screen.getByTestId('profile-notification-unread-dot-notif-order-delivered');
    expect(unreadDot).toBeDefined();
  });
});
