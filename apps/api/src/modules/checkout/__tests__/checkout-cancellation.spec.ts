import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AppConfig } from '@/config/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { CartRepository } from '@/modules/cart/cart.repository.js';
import { CheckoutService } from '@/modules/checkout/checkout.service.js';
import type { OutboxWorkerService } from '@/modules/checkout/outbox-worker.service.js';
import type { PaymentWebhookService } from '@/modules/checkout/payment-webhook.service.js';
import type { FinancialLedgerService } from '@/modules/payments/ledger/financial-ledger.service.js';
import type { PaymentGatewayRegistry } from '@/modules/payments/registry/payment-gateway.registry.js';

describe('CheckoutService - Order Cancellation Flow (TDD)', () => {
  let service: CheckoutService;
  let mockTxManager: Partial<TransactionManager>;
  let mockCartRepo: Partial<CartRepository>;
  let mockGatewayRegistry: Partial<PaymentGatewayRegistry>;
  let mockLedgerService: Partial<FinancialLedgerService>;
  let mockWebhookService: Partial<PaymentWebhookService>;
  let mockOutboxWorker: Partial<OutboxWorkerService>;
  let mockConfig: Partial<AppConfig>;

  const userId = '11111111-1111-1111-1111-111111111111';
  const otherUserId = '99999999-9999-9999-9999-999999999999';
  const orderId = '22222222-2222-2222-2222-222222222222';
  const subOrderId = '33333333-3333-3333-3333-333333333333';
  const orderCode = 'ORD-20261024-TEST';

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

  const createInsertChain = (data: unknown) => {
    const chain: any = {
      values: vi.fn().mockReturnThis(),
      returning: vi
        .fn()
        .mockImplementation(() => Promise.resolve(Array.isArray(data) ? data : [data])),
      onConflictDoNothing: vi.fn().mockReturnThis(),
      execute: vi
        .fn()
        .mockImplementation(() => Promise.resolve(Array.isArray(data) ? data : [data])),
    };
    return chain;
  };

  const createUpdateChain = (data: unknown) => {
    const chain: any = {
      set: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      returning: vi
        .fn()
        .mockImplementation(() => Promise.resolve(Array.isArray(data) ? data : [data])),
      execute: vi
        .fn()
        .mockImplementation(() => Promise.resolve(Array.isArray(data) ? data : [data])),
    };
    return chain;
  };

  let mockTx: any;

  beforeEach(() => {
    mockTx = {
      select: vi.fn(),
      insert: vi.fn().mockImplementation(() => createInsertChain([])),
      update: vi.fn().mockImplementation(() => createUpdateChain([])),
      delete: vi.fn().mockImplementation(() => ({
        where: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue([]),
      })),
    };

    mockTxManager = {
      runAsAdmin: vi.fn().mockImplementation((_tag: string, cb: (tx: Tx) => Promise<unknown>) => {
        return cb(mockTx as unknown as Tx);
      }),
    };

    mockCartRepo = {};
    mockGatewayRegistry = {};
    mockLedgerService = {};
    mockWebhookService = {};
    mockOutboxWorker = {
      notifyImmediateWakeup: vi.fn().mockResolvedValue(undefined),
    };
    mockConfig = {};

    service = new CheckoutService(
      mockTxManager as TransactionManager,
      mockCartRepo as CartRepository,
      mockGatewayRegistry as PaymentGatewayRegistry,
      mockLedgerService as FinancialLedgerService,
      mockWebhookService as PaymentWebhookService,
      mockOutboxWorker as OutboxWorkerService,
      mockConfig as AppConfig,
    );
  });

  it('từ chối người dùng khác hủy đơn (ForbiddenException)', async () => {
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: orderId,
          orderCode,
          buyerId: otherUserId,
          status: 'PENDING_PAYMENT',
        },
      ]),
    );

    await expect(
      service.cancelOrder(userId, orderCode, { reason: 'Tôi muốn đổi địa chỉ' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('chặn hủy đơn khi đơn hàng đã được bàn giao cho bên vận chuyển (PICKED / IN_TRANSIT)', async () => {
    // 1. orders
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: orderId,
          orderCode,
          buyerId: userId,
          status: 'PROCESSING',
        },
      ]),
    );
    // 2. subOrders
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: subOrderId,
          orderId,
          status: 'SHIPPING',
        },
      ]),
    );
    // 3. shipments
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: 'ship-1',
          orderId,
          subOrderId,
          shippingStatus: 'PICKED',
        },
      ]),
    );

    await expect(
      service.cancelOrder(userId, orderCode, { reason: 'Tôi không muốn nhận hàng nữa' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('hủy trực tiếp (Instant Cancellation) khi đơn hàng ở trạng thái AWAITING_CONFIRMATION (chưa được Vendor duyệt)', async () => {
    // 1. orders (PROCESSING / COD hoặc đã trả tiền)
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: orderId,
          orderCode,
          buyerId: userId,
          status: 'PROCESSING',
          selectedPaymentMethod: 'COD',
          grandTotalMinor: 250000,
          appliedPlatformVoucherId: null,
          paidAt: null,
        },
      ]),
    );
    // 2. subOrders (AWAITING_CONFIRMATION)
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: subOrderId,
          orderId,
          status: 'AWAITING_CONFIRMATION',
          vendorVoucherId: null,
        },
      ]),
    );
    // 3. shipments (READY_TO_PICK)
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: 'ship-1',
          orderId,
          subOrderId,
          shippingStatus: 'READY_TO_PICK',
        },
      ]),
    );
    // 4. stockReservations
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: 'res-1',
          orderId,
          variantId: 'var-1',
          quantity: 2,
          status: 'ACTIVE',
        },
      ]),
    );
    // 5. productVariants lock for update
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: 'var-1',
          stockQuantity: 10,
        },
      ]),
    );
    // 6. buyer, for the cancellation email
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([{ email: 'buyer@example.test', fullName: 'Khách mua' }]),
    );
    // 7. subOrders query in getOrderDetail (or post-update)
    vi.spyOn(service, 'getOrderDetail').mockResolvedValue({
      id: orderId,
      orderCode,
      status: 'CANCELLED',
    } as any);

    const result = await service.cancelOrder(userId, orderCode, {
      reason: 'Đặt nhầm số lượng, muốn đặt lại',
    });

    expect(result.status).toBe('CANCELLED');
    expect(mockTx.update).toHaveBeenCalled();

    // Q33: a buyer-initiated cancellation is recorded as such on the sub-orders.
    const writes: Record<string, unknown>[] = mockTx.update.mock.results.flatMap(
      (r: { value: { set: { mock: { calls: Record<string, unknown>[][] } } } }) =>
        r.value.set.mock.calls.map((c) => c[0] ?? {}),
    );
    const cancelledSubOrderWrites = writes.filter(
      (w) => w['status'] === 'CANCELLED' && 'cancelReason' in w && 'cancelInitiator' in w,
    );
    expect(cancelledSubOrderWrites).toHaveLength(1);
    expect(cancelledSubOrderWrites[0]).toMatchObject({ cancelInitiator: 'BUYER' });

    const queued: unknown[] = mockTx.insert.mock.results.flatMap(
      (r: { value: { values: { mock: { calls: unknown[][] } } } }) =>
        r.value.values.mock.calls.map((c) => c[0]),
    );
    expect(queued).toContainEqual(
      expect.objectContaining({ eventType: 'ORDER_CANCELLED_BUYER_EMAIL', aggregateId: orderId }),
    );
  });

  it('gửi Yêu cầu hủy (Cancel Request) khi kiện hàng đã CONFIRMED hoặc PACKING', async () => {
    // 1. orders
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: orderId,
          orderCode,
          buyerId: userId,
          status: 'PROCESSING',
          selectedPaymentMethod: 'COD',
          grandTotalMinor: 250000,
        },
      ]),
    );
    // 2. subOrders (CONFIRMED / PACKING)
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: subOrderId,
          orderId,
          status: 'CONFIRMED',
          vendorVoucherId: null,
        },
      ]),
    );
    // 3. shipments (READY_TO_PICK)
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: 'ship-1',
          orderId,
          subOrderId,
          shippingStatus: 'READY_TO_PICK',
        },
      ]),
    );

    vi.spyOn(service, 'getOrderDetail').mockResolvedValue({
      id: orderId,
      orderCode,
      status: 'PROCESSING',
      cancelReason: '[YÊU CẦU HỦY] Muốn đổi địa chỉ giao hàng',
    } as any);

    const result = await service.cancelOrder(userId, orderCode, {
      reason: 'Muốn đổi địa chỉ giao hàng',
    });

    // Không hủy trực tiếp mà giữ nguyên status, cập nhật cancelReason
    expect(result.status).toBe('PROCESSING');
    expect(result.cancelReason).toContain('YÊU CẦU HỦY');
  });
});
