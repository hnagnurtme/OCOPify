import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { StorageProvider } from '@/integrations/storage/storage.interface.js';
import {
  buildOrderLifecycleNotification,
  deriveOrderCodeFromSubOrderCode,
  insertOrderLifecycleNotification,
} from '@/modules/user-profile/order-notification.helper.js';
import { UserProfileService } from '@/modules/user-profile/user-profile.service.js';

describe('Dynamic In-App Notifications - Order Lifecycle Triggers & UserProfileService (TDD)', () => {
  const userId = '11111111-1111-1111-1111-111111111111';
  const orderCode = 'OCOP-20261031-123456';
  const subOrderCode = 'OCOP-20261031-123456-P1';

  describe('buildOrderLifecycleNotification & deriveOrderCodeFromSubOrderCode', () => {
    it('tách đúng mã đơn hàng tổng từ mã kiện hàng con', () => {
      expect(deriveOrderCodeFromSubOrderCode('OCOP-20261031-123456-P1')).toBe(
        'OCOP-20261031-123456',
      );
      expect(deriveOrderCodeFromSubOrderCode('OCOP-20261031-123456-02')).toBe(
        'OCOP-20261031-123456',
      );
    });

    it('sinh thông báo khi Cửa hàng xác nhận và đóng gói đơn hàng (CONFIRMED & PACKING)', () => {
      const confirmed = buildOrderLifecycleNotification({
        userId,
        orderCode,
        subOrderCode,
        event: 'ORDER_CONFIRMED',
      });
      expect(confirmed.category).toBe('ORDER');
      expect(confirmed.title).toContain(subOrderCode);
      expect(confirmed.content).toContain('Cửa hàng đã tiếp nhận đơn hàng');
      expect(confirmed.actionLink).toBe(`/orders/${orderCode}`);
      expect(confirmed.isRead).toBe(false);

      const packing = buildOrderLifecycleNotification({
        userId,
        orderCode,
        subOrderCode,
        event: 'ORDER_PACKING',
      });
      expect(packing.title).toContain('đang được đóng gói');
      expect(packing.content).toContain('Cửa hàng đang đóng gói kiện hàng');
    });

    it('sinh thông báo khi Bưu tá nhận hàng đi giao (SHIPPING & OUT_FOR_DELIVERY)', () => {
      const shipping = buildOrderLifecycleNotification({
        userId,
        orderCode,
        subOrderCode,
        event: 'ORDER_SHIPPING',
        trackingCode: 'GHTK-998877',
      });
      expect(shipping.title).toContain('Bưu tá đã nhận đơn hàng');
      expect(shipping.content).toContain('GHTK-998877');

      const outForDelivery = buildOrderLifecycleNotification({
        userId,
        orderCode,
        subOrderCode,
        event: 'ORDER_OUT_FOR_DELIVERY',
        trackingCode: 'GHTK-998877',
      });
      expect(outForDelivery.title).toContain('đang giao đến bạn');
      expect(outForDelivery.content).toContain('GHTK-998877');
    });

    it('sinh thông báo khi Giao hàng thành công kèm nhắc kiểm tra hàng trong 72h', () => {
      const delivered = buildOrderLifecycleNotification({
        userId,
        orderCode,
        subOrderCode,
        event: 'ORDER_DELIVERED',
      });
      expect(delivered.title).toBe(`Giao hàng thành công đơn #${subOrderCode}`);
      expect(delivered.content).toContain('trong vòng 72 giờ trước khi hệ thống tự động tất toán');
      expect(delivered.content).not.toContain('(thời gian bảo vệ Escrow)');
      expect(delivered.actionLink).toBe(`/orders/${orderCode}`);
    });

    it('sinh thông báo khi Hoàn tiền khiếu nại thành công', () => {
      const refunded = buildOrderLifecycleNotification({
        userId,
        orderCode,
        subOrderCode,
        event: 'ORDER_REFUNDED',
        refundAmountMinor: 250_000,
      });
      expect(refunded.title).toBe(`Hoàn tiền thành công đơn #${subOrderCode}`);
      expect(refunded.content).toContain('250.000₫');
      expect(refunded.actionLink).toBe(`/orders/${orderCode}`);
    });

    it('insertOrderLifecycleNotification ghi bản ghi vào bảng user_notifications trong transaction', async () => {
      const valuesMock = vi.fn().mockResolvedValue(undefined);
      const insertMock = vi.fn().mockReturnValue({ values: valuesMock });
      const tx = {
        insert: insertMock,
      } as unknown as Tx;

      await insertOrderLifecycleNotification(tx, {
        userId,
        orderCode,
        subOrderCode,
        event: 'ORDER_DELIVERED',
      });

      expect(insertMock).toHaveBeenCalledTimes(1);
      expect(valuesMock).toHaveBeenCalledWith(
        expect.objectContaining({
          userId,
          category: 'ORDER',
          actionLink: `/orders/${orderCode}`,
          isRead: false,
        }),
      );
    });
  });

  describe('UserProfileService — Quản lý thông báo người dùng', () => {
    let service: UserProfileService;
    let mockTx: {
      select: ReturnType<typeof vi.fn>;
      insert: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
    let mockTxManager: Partial<TransactionManager>;

    const createSelectChain = (rows: unknown[]) => ({
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue(rows),
      then: (resolve: (val: unknown) => unknown, reject: (err: unknown) => unknown) =>
        Promise.resolve(rows).then(resolve, reject),
    });

    beforeEach(() => {
      mockTx = {
        select: vi.fn(),
        insert: vi.fn().mockReturnValue({
          values: vi.fn().mockResolvedValue(undefined),
        }),
        update: vi.fn(),
        delete: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(undefined),
        }),
      };

      mockTxManager = {
        runAsCustomer: vi
          .fn()
          .mockImplementation((_uid: string, cb: (tx: Tx) => Promise<unknown>) =>
            cb(mockTx as unknown as Tx),
          ),
      };

      service = new UserProfileService(
        mockTxManager as TransactionManager,
        {} as unknown as StorageProvider,
      );
    });

    it('getNotifications trả về danh sách thông báo từ DB của người dùng', async () => {
      const dbNotif = {
        id: 'notif-uuid-1',
        userId,
        category: 'ORDER' as const,
        title: `Giao hàng thành công đơn #${subOrderCode}`,
        content:
          'Vui lòng kiểm tra sản phẩm trong vòng 72 giờ trước khi hệ thống tự động tất toán cho cửa hàng.',
        actionType: 'VIEW_ORDER' as const,
        actionLink: `/orders/${orderCode}`,
        referenceId: `${subOrderCode}:DELIVERED`,
        isRead: false,
        readAt: null,
        createdAt: new Date('2026-10-31T03:30:00.000Z'),
      };

      mockTx.select
        .mockReturnValueOnce(createSelectChain([{ id: dbNotif.id }]))
        .mockReturnValueOnce(createSelectChain([]))
        .mockReturnValueOnce(createSelectChain([dbNotif]));

      const result = await service.getNotifications(userId, 'ORDER');

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: 'notif-uuid-1',
        category: 'ORDER',
        title: `Giao hàng thành công đơn #${subOrderCode}`,
        isRead: false,
        actionType: 'VIEW_ORDER',
        actionLink: `/orders/${orderCode}`,
      });
    });

    it('getUnreadNotificationCount trả về số lượng thông báo chưa đọc chính xác', async () => {
      mockTx.select
        .mockReturnValueOnce(createSelectChain([{ id: 'existing-id' }]))
        .mockReturnValueOnce(createSelectChain([]))
        .mockReturnValueOnce(createSelectChain([{ total: 4 }]));

      const res = await service.getUnreadNotificationCount(userId);
      expect(res).toEqual({ unreadCount: 4 });
    });

    it('markNotificationRead đánh dấu đã đọc thành công và ném NotFoundException nếu không tồn tại', async () => {
      mockTx.update.mockReturnValueOnce({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([{ id: 'notif-uuid-1', isRead: true }]),
          }),
        }),
      });

      const updated = await service.markNotificationRead(userId, 'notif-uuid-1');
      expect(updated).toEqual({ id: 'notif-uuid-1', isRead: true });

      mockTx.update.mockReturnValueOnce({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

      await expect(service.markNotificationRead(userId, 'notif-missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('markAllNotificationsRead đánh dấu toàn bộ thông báo chưa đọc thành đã đọc', async () => {
      mockTx.update.mockReturnValueOnce({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([{ id: 'n1' }, { id: 'n2' }, { id: 'n3' }]),
          }),
        }),
      });

      const res = await service.markAllNotificationsRead(userId);
      expect(res).toEqual({ updatedCount: 3 });
    });

    it('không gửi thông báo khuyến mãi chào mừng nếu Admin chưa tạo hoặc đã tắt WELCOME_PROMO_VOUCHER', async () => {
      // 1. Check existing notifs -> [] (chưa có)
      // 2. Check recent sub_orders -> []
      // 3. Check active WELCOME_PROMO_VOUCHER -> [] (không có)
      // 4. Check active WELCOME_PROMO_VOUCHER in syncWelcomePromoNotification -> []
      // 5. Query userNotifications -> []
      const valuesMock = vi.fn().mockResolvedValue(undefined);
      mockTx.insert.mockReturnValue({ values: valuesMock });

      mockTx.select
        .mockReturnValueOnce(createSelectChain([]))
        .mockReturnValueOnce(createSelectChain([]))
        .mockReturnValueOnce(createSelectChain([]))
        .mockReturnValueOnce(createSelectChain([]))
        .mockReturnValueOnce(createSelectChain([]));

      await service.getNotifications(userId);

      // Verify that tx.insert was called with only SYSTEM welcome notification, NO PROMOTION
      const insertedRows = valuesMock.mock.calls[0]?.[0] as
        | {
            category: string;
          }[]
        | undefined;
      expect(insertedRows?.some((r) => r.category === 'PROMOTION')).toBe(false);
      expect(insertedRows?.some((r) => r.category === 'SYSTEM')).toBe(true);
    });

    it('gửi thông báo khuyến mãi chào mừng nếu Admin đã tạo và bật WELCOME_PROMO_VOUCHER', async () => {
      const welcomeVoucher = {
        code: 'WELCOME_PROMO_VOUCHER',
        title: 'Voucher ưu đãi chào mừng thành viên mới',
        description: 'Giảm 50.000đ cho đơn hàng đầu tiên trên OCOPify',
      };

      const valuesMock = vi.fn().mockResolvedValue(undefined);
      mockTx.insert.mockReturnValue({ values: valuesMock });

      // 1. Check existing notifs -> []
      // 2. Check recent sub_orders -> []
      // 3. Check active WELCOME_PROMO_VOUCHER -> [welcomeVoucher]
      // 4. Check active WELCOME_PROMO_VOUCHER in sync -> [welcomeVoucher]
      // 5. Query userNotifications
      mockTx.select
        .mockReturnValueOnce(createSelectChain([]))
        .mockReturnValueOnce(createSelectChain([]))
        .mockReturnValueOnce(createSelectChain([welcomeVoucher]))
        .mockReturnValueOnce(createSelectChain([welcomeVoucher]))
        .mockReturnValueOnce(createSelectChain([]));

      await service.getNotifications(userId);

      const insertedRows = valuesMock.mock.calls[0]?.[0] as
        | {
            category: string;
            title: string;
            referenceId: string;
          }[]
        | undefined;
      const promoNotif = insertedRows?.find((r) => r.category === 'PROMOTION');
      expect(promoNotif).toBeDefined();
      expect(promoNotif?.title).toBe(welcomeVoucher.title);
      expect(promoNotif?.referenceId).toBe('WELCOME_PROMO_VOUCHER');
    });
  });
});
