import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { FinancialLedgerService } from '@/modules/payments/ledger/financial-ledger.service.js';
import { SubOrderLifecycleService } from '@/modules/vendor-orders/sub-order-lifecycle.service.js';

/** Read last on a cancellation, for the buyer's email. */
const BUYER = { email: 'buyer@example.test', fullName: 'Khách mua' };

describe('SubOrderLifecycleService', () => {
  let service: SubOrderLifecycleService;
  let mockTxManager: Partial<TransactionManager>;
  let mockLedgerService: Partial<FinancialLedgerService>;

  const subOrderId = '44444444-4444-4444-4444-444444444444';
  const orderId = '55555555-5555-5555-5555-555555555555';

  const createMockDbQuery = (data: unknown) => {
    const list = Array.isArray(data) ? data : [data];
    const chain: any = {
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      for: vi.fn().mockReturnThis(),
      returning: vi.fn().mockImplementation(() => Promise.resolve(list)),
      execute: vi.fn().mockImplementation(() => Promise.resolve(list)),
      then: (resolve: any, reject: any) => Promise.resolve(list).then(resolve, reject),
    };
    return chain;
  };

  const createUpdateChain = (data: unknown) => {
    const list = Array.isArray(data) ? data : [data];
    const chain: any = {
      set: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      returning: vi.fn().mockImplementation(() => Promise.resolve(list)),
      execute: vi.fn().mockImplementation(() => Promise.resolve(list)),
    };
    return chain;
  };

  let mockTx: any;

  beforeEach(() => {
    mockTx = {
      select: vi.fn(),
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          onConflictDoNothing: vi.fn().mockResolvedValue([]),
          execute: vi.fn().mockResolvedValue([]),
        }),
      }),
      update: vi.fn().mockImplementation(() => createUpdateChain([])),
    };

    mockTxManager = {
      runAsAdmin: vi.fn().mockImplementation((_tag: string, cb: (tx: Tx) => Promise<unknown>) => {
        return cb(mockTx as unknown as Tx);
      }),
    };

    mockLedgerService = {
      recordCodCollectedByCarrier: vi.fn().mockResolvedValue(undefined),
    };

    service = new SubOrderLifecycleService(
      mockTxManager as TransactionManager,
      mockLedgerService as FinancialLedgerService,
    );
  });

  it('HTX từ chối yêu cầu hủy đơn: cập nhật lý do từ chối [TỪ CHỐI HỦY] và giữ nguyên trạng thái', async () => {
    const mockSubOrder = {
      id: subOrderId,
      orderId,
      vendorId: 'vendor-1',
      buyerId: 'buyer-1',
      status: 'CONFIRMED',
      cancelReason: '[YÊU CẦU HỦY] Tôi đổi ý',
    };
    const mockOrder = {
      id: orderId,
      status: 'PROCESSING',
    };

    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockSubOrder]));
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockOrder]));

    const result = await service.reviewCancelRequest(subOrderId, {
      approved: false,
      rejectionReason: 'Hàng đã được đóng gói và gọi bưu tá đến lấy',
    });

    expect(result.approved).toBe(false);
    expect(result.status).toBe('CONFIRMED');
    expect(mockTx.update).toHaveBeenCalled();
  });

  it('HTX chấp thuận yêu cầu hủy đơn: hoàn tồn kho, hủy shipment, chuyển subOrder sang CANCELLED', async () => {
    const mockSubOrder = {
      id: subOrderId,
      orderId,
      vendorId: 'vendor-1',
      buyerId: 'buyer-1',
      status: 'CONFIRMED',
      cancelReason: '[YÊU CẦU HỦY] Tôi đổi ý',
      vendorVoucherId: null,
      escrowStatus: 'HOLDING',
      payableMinor: 120000,
    };
    const mockOrder = {
      id: orderId,
      selectedPaymentMethod: 'COD',
      appliedPlatformVoucherId: null,
    };
    const mockReservation = {
      id: 'res-1',
      subOrderId,
      variantId: 'var-1',
      quantity: 1,
      status: 'ACTIVE',
    };

    // 1. subOrder
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockSubOrder]));
    // 2. order
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockOrder]));
    // 3. reservations
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockReservation]));
    // 4. siblingSubOrders
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([{ id: subOrderId, status: 'CANCELLED' }]),
    );
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([BUYER]));

    const result = await service.reviewCancelRequest(subOrderId, {
      approved: true,
    });

    expect(result.approved).toBe(true);
    expect(result.status).toBe('CANCELLED');
    expect(mockTx.update).toHaveBeenCalled();

    // Q33: the vendor agreed to the buyer's request, so the buyer is the
    // initiator and the shop's cancellation rate is untouched.
    const writes: Record<string, unknown>[] = mockTx.update.mock.results.flatMap(
      (r: { value: { set: { mock: { calls: Record<string, unknown>[][] } } } }) =>
        r.value.set.mock.calls.map((c) => c[0] ?? {}),
    );
    const cancelled = writes.filter((w) => w['status'] === 'CANCELLED' && 'cancelInitiator' in w);
    expect(cancelled).toHaveLength(1);
    expect(cancelled[0]).toMatchObject({ cancelInitiator: 'BUYER' });
  });
  it('HTX tự hủy đơn (không có yêu cầu của khách): ghi nhận người hủy là VENDOR', async () => {
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: subOrderId,
          orderId,
          vendorId: 'vendor-1',
          buyerId: 'buyer-1',
          status: 'CONFIRMED',
          cancelReason: null,
          escrowStatus: 'HOLDING',
          vendorVoucherId: null,
          payableMinor: 120000,
        },
      ]),
    );
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        { id: orderId, selectedPaymentMethod: 'COD', appliedPlatformVoucherId: null },
      ]),
    );
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([]));
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([{ id: subOrderId, status: 'CANCELLED' }]),
    );
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([BUYER]));

    await service.reviewCancelRequest(subOrderId, { approved: true, cancelReason: 'Hết hàng' });

    const writes: Record<string, unknown>[] = mockTx.update.mock.results.flatMap(
      (r: { value: { set: { mock: { calls: Record<string, unknown>[][] } } } }) =>
        r.value.set.mock.calls.map((c) => c[0] ?? {}),
    );
    const cancelled = writes.filter((w) => w['status'] === 'CANCELLED' && 'cancelInitiator' in w);
    expect(cancelled[0]).toMatchObject({
      cancelInitiator: 'VENDOR',
      cancelReason: 'Người bán chủ động hủy đơn hàng: Hết hàng',
    });
    expect(mockTx.insert.mock.results[0].value.values).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'ORDER_CANCELLED_BUYER_EMAIL',
        aggregateType: 'SUB_ORDER',
        aggregateId: subOrderId,
        payload: expect.objectContaining({ buyerEmail: BUYER.email }),
      }),
    );
  });

  it('HTX từ chối khi khách chưa gửi yêu cầu hủy: báo lỗi', async () => {
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        { id: subOrderId, orderId, vendorId: 'vendor-1', buyerId: 'buyer-1', status: 'CONFIRMED' },
      ]),
    );
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([{ id: orderId }]));

    await expect(service.reviewCancelRequest(subOrderId, { approved: false })).rejects.toThrow(
      'chưa có yêu cầu hủy',
    );
  });

  describe('không hoàn tiền lần hai qua cancel-review', () => {
    const PREPAID_ORDER = {
      id: orderId,
      status: 'PAID',
      selectedPaymentMethod: 'PAYOS',
      paidAt: new Date('2026-12-01T00:00:00.000Z'),
      appliedPlatformVoucherId: null,
    };

    const givenSubOrder = (overrides: Record<string, unknown>) => {
      mockTx.select.mockImplementationOnce(() =>
        createMockDbQuery([
          {
            id: subOrderId,
            orderId,
            vendorId: 'vendor-1',
            buyerId: 'buyer-1',
            escrowStatus: 'HOLDING',
            cancelReason: null,
            vendorVoucherId: null,
            payableMinor: 120000,
            ...overrides,
          },
        ]),
      );
      mockTx.select.mockImplementationOnce(() => createMockDbQuery([PREPAID_ORDER]));
      mockTx.select.mockImplementation(() => createMockDbQuery([]));
    };

    it.each(['PENDING_PAYMENT', 'DISPUTED', 'RETURNED', 'DELIVERED', 'COMPLETED', 'CANCELLED'])(
      'từ chối khi đơn con ở %s, kể cả khi còn yêu cầu hủy cũ của khách',
      async (status) => {
        for (const cancelReason of [null, '[YÊU CẦU HỦY] Tôi đổi ý']) {
          mockTx.select.mockReset();
          givenSubOrder({ status, cancelReason });

          await expect(service.reviewCancelRequest(subOrderId, { approved: true })).rejects.toThrow(
            'không thể xử lý yêu cầu hủy',
          );
        }
        expect(mockTx.update).not.toHaveBeenCalled();
        expect(mockTx.insert).not.toHaveBeenCalled();
      },
    );

    it.each(['FROZEN', 'REFUNDED', 'RELEASED'])(
      'từ chối đồng ý hủy kiện SHIPPING khi ký quỹ đã %s (kiện chuyển hoàn đã mở khoản hoàn)',
      async (escrowStatus) => {
        givenSubOrder({
          status: 'SHIPPING',
          escrowStatus,
          cancelReason: '[YÊU CẦU HỦY] Tôi đổi ý',
        });

        await expect(service.reviewCancelRequest(subOrderId, { approved: true })).rejects.toThrow(
          'ký quỹ',
        );
        expect(mockTx.update).not.toHaveBeenCalled();
        expect(mockTx.insert).not.toHaveBeenCalled();
      },
    );
  });

  describe('kiện đang chuyển hoàn', () => {
    const givenShippingCod = (shippingStatus: string) => {
      mockTx.select.mockImplementationOnce(() =>
        createMockDbQuery([
          {
            id: subOrderId,
            orderId,
            vendorId: 'vendor-1',
            buyerId: 'buyer-1',
            status: 'SHIPPING',
            escrowStatus: 'HOLDING',
            cancelReason: '[YÊU CẦU HỦY] Tôi đổi ý',
            vendorVoucherId: null,
            payableMinor: 120000,
          },
        ]),
      );
      mockTx.select.mockImplementationOnce(() =>
        createMockDbQuery([
          { id: orderId, selectedPaymentMethod: 'COD', appliedPlatformVoucherId: null },
        ]),
      );
      mockTx.select.mockImplementationOnce(() => createMockDbQuery([{ shippingStatus }]));
      mockTx.select.mockImplementation(() => createMockDbQuery([]));
    };

    it.each(['RETURNING', 'RETURNED'])(
      'từ chối đồng ý hủy khi vận đơn ở %s, không cộng lại kho',
      async (shippingStatus) => {
        givenShippingCod(shippingStatus);

        await expect(service.reviewCancelRequest(subOrderId, { approved: true })).rejects.toThrow(
          'chuyển hoàn',
        );
        expect(mockTx.update).not.toHaveBeenCalled();
      },
    );

    it('vẫn đồng ý hủy được khi kiện còn trên đường giao', async () => {
      givenShippingCod('IN_TRANSIT');

      const result = await service.reviewCancelRequest(subOrderId, { approved: true });

      expect(result.status).toBe('CANCELLED');
    });
  });
});
