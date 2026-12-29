import { BadRequestException, ConflictException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import { MockCarrierService } from '@/modules/logistics/services/mock-carrier.service.js';
import type { FinancialLedgerService } from '@/modules/payments/ledger/financial-ledger.service.js';

const ACTOR_ID = '99999999-9999-9999-9999-999999999999';

describe('MockCarrierService (TDD)', () => {
  let service: MockCarrierService;
  let mockTxManager: Partial<TransactionManager>;
  let mockLedgerService: Partial<FinancialLedgerService>;

  const shipmentId = '33333333-3333-3333-3333-333333333333';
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

    service = new MockCarrierService(
      mockTxManager as TransactionManager,
      mockLedgerService as FinancialLedgerService,
    );
  });

  it('chặn bước nhảy trạng thái không hợp lệ (ví dụ: READY_TO_PICK nhảy cóc sang DELIVERED)', async () => {
    // Mock shipment hiện tại đang là READY_TO_PICK
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: shipmentId,
          subOrderId,
          orderId,
          shippingStatus: 'READY_TO_PICK',
          codStatus: 'UNCOLLECTED',
          codAmountMinor: 150000,
        },
      ]),
    );

    await expect(
      service.updateShipmentStatus(
        shipmentId,
        {
          shippingStatus: 'DELIVERED',
          codCollected: true,
        },
        ACTOR_ID,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('giao hàng thành công & thu tiền COD: cập nhật DELIVERED, COLLECTED và ghi bút toán sổ cái', async () => {
    const mockShipment = {
      id: shipmentId,
      subOrderId,
      orderId,
      trackingCode: 'GHTK-OCOP-TEST-01',
      carrierCode: 'GHTK',
      direction: 'FORWARD',
      shippingStatus: 'OUT_FOR_DELIVERY',
      codStatus: 'UNCOLLECTED',
      codAmountMinor: 150000,
      deliveryAttempts: [],
    };

    const mockSubOrder = {
      id: subOrderId,
      orderId,
      vendorId: 'vendor-1',
      subOrderCode: 'OCOP-TEST-01',
      status: 'SHIPPING',
      payableMinor: 150000,
    };

    const mockOrder = {
      id: orderId,
      orderCode: 'OCOP-TEST',
      buyerId: 'buyer-1',
      status: 'PROCESSING',
      selectedPaymentMethod: 'COD',
    };

    // 1. Query shipment
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockShipment]));
    // 2. Query subOrder
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockSubOrder]));
    // 3. Query order
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockOrder]));
    // 4. Query all sibling sub-orders for state aggregation
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([{ id: subOrderId, status: 'DELIVERED' }]),
    );

    let updatedShipmentSet: any = null;
    let updatedSubOrderSet: any = null;

    mockTx.update.mockImplementation(() => ({
      set: vi.fn().mockImplementation((val) => {
        if (!updatedShipmentSet) {
          updatedShipmentSet = val;
        } else if (!updatedSubOrderSet) {
          updatedSubOrderSet = val;
        }
        return {
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([{ ...mockShipment, ...val }]),
            execute: vi.fn().mockResolvedValue([]),
          }),
        };
      }),
    }));

    await service.updateShipmentStatus(
      shipmentId,
      {
        shippingStatus: 'DELIVERED',
        codCollected: true,
        notes: 'Khách nhận và thanh toán đủ',
      },
      ACTOR_ID,
    );

    // Kiểm tra cập nhật Shipment
    expect(updatedShipmentSet.shippingStatus).toBe('DELIVERED');
    expect(updatedShipmentSet.codStatus).toBe('COLLECTED');
    expect(updatedShipmentSet.codCollectedAt).toBeDefined();

    // Kiểm tra ghi nhận bút toán COD vào sổ cái tài chính
    expect(mockLedgerService.recordCodCollectedByCarrier).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        codAmountMinor: 150000,
      }),
    );
  });

  it('xử lý giao hàng thất bại (DELIVERY_FAILED): ghi nhật ký lần giao và lưu lý do', async () => {
    const mockShipment = {
      id: shipmentId,
      subOrderId,
      orderId,
      trackingCode: 'GHTK-OCOP-TEST-02',
      direction: 'FORWARD',
      shippingStatus: 'OUT_FOR_DELIVERY',
      codStatus: 'UNCOLLECTED',
      codAmountMinor: 150000,
      deliveryAttempts: [],
    };

    const mockSubOrder = {
      id: subOrderId,
      orderId,
      vendorId: 'vendor-1',
      subOrderCode: 'OCOP-TEST-02',
      status: 'SHIPPING',
    };

    const mockOrder = {
      id: orderId,
      orderCode: 'OCOP-TEST-02',
      buyerId: 'buyer-1',
      status: 'PROCESSING',
    };

    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockShipment]));
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockSubOrder]));
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockOrder]));
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([{ id: subOrderId, status: 'SHIPPING' }]),
    );

    let updatedSet: any = null;
    mockTx.update.mockImplementation(() => ({
      set: vi.fn().mockImplementation((val) => {
        updatedSet = val;
        return {
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([{ ...mockShipment, ...val }]),
            execute: vi.fn().mockResolvedValue([]),
          }),
        };
      }),
    }));

    await service.updateShipmentStatus(
      shipmentId,
      {
        shippingStatus: 'DELIVERY_FAILED',
        failureReason: 'Khách không nghe máy lần 1',
      },
      ACTOR_ID,
    );

    expect(updatedSet.shippingStatus).toBe('DELIVERY_FAILED');
    expect(updatedSet.deliveryAttempts).toHaveLength(1);
    expect(updatedSet.deliveryAttempts[0].reason).toBe('Khách không nghe máy lần 1');
  });

  it('lần giao thất bại thứ 3 tự chuyển vận đơn sang RETURNING (DR-0057 A1)', async () => {
    const mockShipment = {
      id: shipmentId,
      subOrderId,
      orderId,
      trackingCode: 'GHTK-OCOP-TEST-03',
      direction: 'FORWARD',
      shippingStatus: 'OUT_FOR_DELIVERY',
      codStatus: 'UNCOLLECTED',
      codAmountMinor: 150000,
      deliveryAttempts: [
        { attemptNo: 1, occurredAt: '2026-11-20T01:00:00.000Z', reason: 'Không nghe máy' },
        { attemptNo: 2, occurredAt: '2026-11-21T01:00:00.000Z', reason: 'Không nghe máy' },
      ],
    };
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockShipment]));
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        { id: subOrderId, orderId, subOrderCode: 'OCOP-TEST-03', status: 'SHIPPING' },
      ]),
    );
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([{ id: orderId, orderCode: 'OCOP-TEST-03', status: 'PAID' }]),
    );
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([{ id: subOrderId, status: 'SHIPPING' }]),
    );

    let updatedSet: any = null;
    mockTx.update.mockImplementation(() => ({
      set: vi.fn().mockImplementation((val) => {
        updatedSet ??= val;
        return {
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([{ ...mockShipment, ...val }]),
            execute: vi.fn().mockResolvedValue([]),
          }),
        };
      }),
    }));

    await service.updateShipmentStatus(
      shipmentId,
      {
        shippingStatus: 'DELIVERY_FAILED',
        failureReason: 'Khách từ chối nhận',
      },
      ACTOR_ID,
    );

    expect(updatedSet.shippingStatus).toBe('RETURNING');
    expect(updatedSet.deliveryAttempts).toHaveLength(3);
  });

  describe('phạm vi của bưu tá (DR-0068)', () => {
    const given = (
      shipment: Record<string, unknown>,
      subOrder: Record<string, unknown>,
      order: Record<string, unknown>,
      updated?: unknown[],
    ) => {
      const row = {
        id: shipmentId,
        subOrderId,
        orderId,
        trackingCode: 'GHTK-OCOP-TEST-09',
        direction: 'FORWARD',
        shippingStatus: 'OUT_FOR_DELIVERY',
        codStatus: 'UNCOLLECTED',
        codAmountMinor: 0,
        deliveryAttempts: [],
        ...shipment,
      };
      const sub = {
        id: subOrderId,
        orderId,
        vendorId: 'vendor-1',
        buyerId: 'buyer-1',
        subOrderCode: 'OCOP-TEST-09-P1',
        status: 'SHIPPING',
        escrowStatus: 'HOLDING',
        ...subOrder,
      };
      mockTx.select.mockImplementationOnce(() => createMockDbQuery([row]));
      mockTx.select.mockImplementationOnce(() => createMockDbQuery([sub]));
      mockTx.select.mockImplementationOnce(() =>
        createMockDbQuery([
          {
            id: orderId,
            orderCode: 'OCOP-TEST-09',
            status: 'PROCESSING',
            selectedPaymentMethod: 'COD',
            paidAt: null,
            ...order,
          },
        ]),
      );
      mockTx.select.mockImplementation(() =>
        createMockDbQuery([{ id: subOrderId, status: sub.status }]),
      );
      mockTx.update.mockImplementation(() => createUpdateChain(updated ?? [row]));
    };

    // Every insert shares one `values` mock, so its calls are read once.
    const historyRows = (): Record<string, unknown>[] =>
      (mockTx.insert().values.mock.calls as Record<string, unknown>[][])
        .map((call) => call[0] ?? {})
        .filter((value) => value['entityType'] === 'SUB_ORDER');

    it.each(['AWAITING_CONFIRMATION', 'CONFIRMED', 'PACKING', 'PENDING_PAYMENT'])(
      'không lấy được kiện khi gian hàng chưa bàn giao (%s)',
      async (status) => {
        given({ shippingStatus: 'READY_TO_PICK' }, { status }, {});

        await expect(
          service.updateShipmentStatus(shipmentId, { shippingStatus: 'PICKED' }, ACTOR_ID),
        ).rejects.toThrow('chưa bàn giao');
        expect(mockTx.update).not.toHaveBeenCalled();
        expect(mockTx.insert).not.toHaveBeenCalled();
      },
    );

    it('lấy được kiện thu hồi từ khách và ghi lịch sử, không đổi đơn con', async () => {
      given({ shippingStatus: 'READY_TO_PICK', direction: 'RETURN' }, { status: 'DISPUTED' }, {});

      await service.updateShipmentStatus(shipmentId, { shippingStatus: 'PICKED' }, ACTOR_ID);

      expect(mockTx.update).toHaveBeenCalledTimes(1);
      expect(historyRows()).toEqual([
        expect.objectContaining({ fromStatus: 'DISPUTED', toStatus: 'DISPUTED' }),
      ]);
    });

    it.each([
      ['PICKED', 'IN_TRANSIT'],
      ['IN_TRANSIT', 'OUT_FOR_DELIVERY'],
      ['OUT_FOR_DELIVERY', 'DELIVERED'],
      ['DELIVERY_FAILED', 'OUT_FOR_DELIVERY'],
    ] as const)('không giao tiếp đơn đã hủy (%s sang %s)', async (from, to) => {
      given({ shippingStatus: from }, { status: 'CANCELLED' }, {});

      await expect(
        service.updateShipmentStatus(shipmentId, { shippingStatus: to }, ACTOR_ID),
      ).rejects.toThrow('không thể giao tiếp');
      expect(mockTx.update).not.toHaveBeenCalled();
    });

    it('không giao đơn VNPay chưa trả tiền', async () => {
      given({}, {}, { selectedPaymentMethod: 'VNPAY' });

      await expect(
        service.updateShipmentStatus(shipmentId, { shippingStatus: 'DELIVERED' }, ACTOR_ID),
      ).rejects.toThrow('chưa được thanh toán');
      expect(mockTx.update).not.toHaveBeenCalled();
    });

    it('giao được đơn VNPay đã trả tiền và ghi một dòng lịch sử DELIVERED', async () => {
      given({}, {}, { selectedPaymentMethod: 'VNPAY', paidAt: new Date() });

      await service.updateShipmentStatus(shipmentId, { shippingStatus: 'DELIVERED' }, ACTOR_ID);

      expect(historyRows()).toEqual([
        expect.objectContaining({
          fromStatus: 'SHIPPING',
          toStatus: 'DELIVERED',
          actorType: 'ADMIN',
          actorId: ACTOR_ID,
        }),
      ]);
    });

    it('giao xong khi kiện khác đã trả hàng thì đơn tổng thành PARTIALLY_COMPLETED', async () => {
      given({}, {}, {});
      mockTx.select.mockImplementation(() =>
        createMockDbQuery([
          { id: subOrderId, status: 'SHIPPING' },
          { id: 'sub-order-returned', status: 'RETURNED' },
        ]),
      );

      await service.updateShipmentStatus(shipmentId, { shippingStatus: 'DELIVERED' }, ACTOR_ID);

      const orderUpdate = mockTx.update.mock.calls.findIndex(
        (call: unknown[]) => call[0] === schema.orders,
      );
      expect(orderUpdate).toBeGreaterThanOrEqual(0);
      expect(mockTx.update.mock.results[orderUpdate]?.value.set).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'PARTIALLY_COMPLETED' }),
      );
    });

    it('kiện của đơn đã hủy vẫn chuyển hoàn được, không mở khoản hoàn tiền', async () => {
      given(
        { shippingStatus: 'RETURNING' },
        { status: 'CANCELLED' },
        { selectedPaymentMethod: 'VNPAY', paidAt: null },
      );

      await service.updateShipmentStatus(shipmentId, { shippingStatus: 'RETURNED' }, ACTOR_ID);

      expect(mockTx.insert).toHaveBeenCalledTimes(1);
      expect(historyRows()).toHaveLength(1);
    });

    it('báo lại cùng trạng thái không ghi gì, không ghi sổ COD lần hai', async () => {
      given({ shippingStatus: 'DELIVERED', codAmountMinor: 150000 }, { status: 'COMPLETED' }, {});

      await service.updateShipmentStatus(shipmentId, { shippingStatus: 'DELIVERED' }, ACTOR_ID);

      expect(mockTx.update).not.toHaveBeenCalled();
      expect(mockTx.insert).not.toHaveBeenCalled();
      expect(mockLedgerService.recordCodCollectedByCarrier).not.toHaveBeenCalled();
    });

    it('thua một thao tác khác thì báo xung đột và không ghi lịch sử', async () => {
      given({}, {}, {}, []);

      await expect(
        service.updateShipmentStatus(shipmentId, { shippingStatus: 'DELIVERED' }, ACTOR_ID),
      ).rejects.toThrow(ConflictException);
      expect(mockTx.insert).not.toHaveBeenCalled();
    });
  });
});
