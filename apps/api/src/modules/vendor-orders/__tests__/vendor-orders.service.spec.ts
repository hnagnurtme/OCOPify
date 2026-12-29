import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import type * as schema from '@/core/database/schema/index.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { DisputeRetrievalService } from '@/modules/disputes/index.js';
import type { ShipmentReturnsService } from '@/modules/logistics/index.js';
import {
  VendorOrderContextRequiredError,
  VendorOrderNotFoundError,
  VendorOrderShipmentMissingError,
  VendorOrderTransitionError,
} from '@/modules/vendor-orders/errors/vendor-order.errors.js';
import type { SubOrderLifecycleService } from '@/modules/vendor-orders/sub-order-lifecycle.service.js';
import type {
  VendorOrdersRepository,
  VendorSubOrderRow,
} from '@/modules/vendor-orders/vendor-orders.repository.js';
import { VendorOrdersService } from '@/modules/vendor-orders/vendor-orders.service.js';

const VENDOR_A = '11111111-1111-1111-1111-111111111111';
const VENDOR_B = '22222222-2222-2222-2222-222222222222';
const SUB_ORDER_ID = '33333333-3333-3333-3333-333333333333';
const BUYER_ID = '44444444-4444-4444-4444-444444444444';
const ORDER_ID = '55555555-5555-5555-5555-555555555555';
const SHIPMENT_ID = '66666666-6666-6666-6666-666666666666';
const CODE = 'OCOP-20260601-123456-P1';

const dummyTx = {} as unknown as Tx;

function subOrder(overrides: Partial<schema.SubOrder> = {}): schema.SubOrder {
  return {
    id: SUB_ORDER_ID,
    subOrderCode: CODE,
    orderId: ORDER_ID,
    vendorId: VENDOR_A,
    buyerId: BUYER_ID,
    packageIndex: 1,
    status: 'AWAITING_CONFIRMATION',
    escrowStatus: 'HOLDING',
    payoutStatus: 'HOLDING',
    rawSubtotalMinor: 100_000,
    vendorVoucherId: null,
    vendorVoucherCodeSnapshot: null,
    vendorDiscountMinor: 0,
    subOrderValueMinor: 100_000,
    platformDiscountAllocatedMinor: 0,
    shippingFeeMinor: 20_000,
    shippingDiscountAllocatedMinor: 0,
    payableMinor: 120_000,
    commissionRateBps: 800,
    commissionAmountMinor: 8_000,
    vendorNetEarningMinor: 92_000,
    totalWeightGrams: 500,
    confirmByAt: null,
    confirmedAt: null,
    shippedAt: null,
    deliveredAt: null,
    escrowReleaseAt: null,
    completedAt: null,
    cancelledAt: null,
    cancelReason: null,
    cancelInitiator: null,
    createdAt: new Date('2026-06-01T00:00:00Z'),
    updatedAt: new Date('2026-06-01T00:00:00Z'),
    ...overrides,
  };
}

function row(overrides: Partial<schema.SubOrder> = {}): VendorSubOrderRow {
  return {
    subOrder: subOrder(overrides),
    itemCount: 2,
    totalQuantity: 3,
    shippingStatus: 'READY_TO_PICK',
    trackingCode: 'GHTK-OCOP-20260601-123456-01',
    recipientName: 'Nguyễn Thị Mai',
  };
}

function shipment(overrides: Partial<schema.Shipment> = {}): schema.Shipment {
  return {
    id: SHIPMENT_ID,
    subOrderId: SUB_ORDER_ID,
    orderId: ORDER_ID,
    vendorId: VENDOR_A,
    carrierCode: 'GHTK',
    direction: 'FORWARD',
    trackingCode: 'GHTK-OCOP-20260601-123456-01',
    shippingStatus: 'READY_TO_PICK',
    codStatus: 'UNCOLLECTED',
    codAmountMinor: 120_000,
    shippingFeeMinor: 20_000,
    weightGrams: 500,
    reconciliationId: null,
    codCollectedAt: null,
    deliveredAt: null,
    returnedAt: null,
    returnReceivedAt: null,
    returnCondition: null,
    senderAddressSnapshot: {
      name: 'HTX A',
      phone: '19001000',
      addressLine: 'Thôn 1',
      wardName: 'Trung tâm',
      districtName: null,
      provinceName: 'Hà Giang',
      fullAddressText: 'Thôn 1, Trung tâm, Hà Giang',
    },
    recipientAddressSnapshot: {
      name: 'Nguyễn Thị Mai',
      phone: '0900000000',
      addressLine: '12 Lê Lợi',
      wardName: 'Phường 1',
      districtName: 'Quận 1',
      provinceName: 'TP Hồ Chí Minh',
      fullAddressText: '12 Lê Lợi, Phường 1, Quận 1, TP Hồ Chí Minh',
    },
    carrierNotes: null,
    deliveryAttempts: [],
    createdAt: new Date('2026-06-01T00:00:00Z'),
    updatedAt: new Date('2026-06-01T00:00:00Z'),
    ...overrides,
  };
}

const staff: AuthContext = {
  id: '77777777-7777-7777-7777-777777777777',
  jti: 'test-session',
  email: 'staff@htx.test',
  role: 'VENDOR_STAFF',
  activeVendorId: VENDOR_A,
  activeVendorRole: 'STAFF',
};

describe('VendorOrdersService — luật chuyển trạng thái', () => {
  let service: VendorOrdersService;
  let repo: Partial<VendorOrdersRepository>;
  let txManager: Partial<TransactionManager>;
  let lifecycle: Partial<SubOrderLifecycleService>;
  let returns: Partial<ShipmentReturnsService>;
  let retrievals: Partial<DisputeRetrievalService>;

  beforeEach(() => {
    repo = {
      findOneByCode: vi.fn().mockResolvedValue(row()),
      findItems: vi.fn().mockResolvedValue([]),
      findShipment: vi.fn().mockResolvedValue(shipment()),
      findRetrievalShipment: vi.fn().mockResolvedValue(null),
      findHistory: vi.fn().mockResolvedValue([]),
      advanceStatus: vi.fn().mockResolvedValue(subOrder()),
      markShipmentPicked: vi.fn().mockResolvedValue(shipment({ shippingStatus: 'PICKED' })),
      recordHistory: vi.fn().mockResolvedValue(undefined),
      countByStatus: vi.fn().mockResolvedValue([]),
      countOverdueConfirmations: vi.fn().mockResolvedValue(0),
    };

    txManager = {
      runInVendorContext: vi
        .fn()
        .mockImplementation((_vendorId: string, callback: (tx: Tx) => Promise<unknown>) =>
          callback(dummyTx),
        ),
    };

    retrievals = {
      hasOpenRetrieval: vi.fn().mockResolvedValue(false),
      receive: vi.fn().mockResolvedValue(undefined),
    };

    returns = {
      receiveRtoParcel: vi.fn().mockResolvedValue(subOrder({ status: 'RETURNED' })),
    };

    lifecycle = {
      confirmSubOrder: vi.fn().mockResolvedValue(subOrder({ status: 'CONFIRMED' })),
      reviewCancelRequest: vi.fn().mockResolvedValue({
        subOrderId: SUB_ORDER_ID,
        status: 'CANCELLED',
        approved: true,
        message: 'Đã huỷ',
      }),
    };

    service = new VendorOrdersService(
      repo as VendorOrdersRepository,
      txManager as TransactionManager,
      lifecycle as SubOrderLifecycleService,
      returns as ShipmentReturnsService,
      retrievals as DisputeRetrievalService,
    );
  });

  it('chạy mọi truy vấn trong phiên của đúng gian hàng trên JWT', async () => {
    await service.getOrder(CODE, staff);

    expect(txManager.runInVendorContext).toHaveBeenCalledWith(VENDOR_A, expect.any(Function));
  });

  it('từ chối phiên chưa gắn gian hàng nào', async () => {
    const orphan: AuthContext = { ...staff, activeVendorId: undefined };

    await expect(service.getOrder(CODE, orphan)).rejects.toBeInstanceOf(
      VendorOrderContextRequiredError,
    );
  });

  /*
   * The second layer of plan/08 §4.1. The repository is told to return a row
   * belonging to another cooperative — what a broken `WHERE` or a disabled
   * policy would produce — and `subject('Order', row)` has to refuse it. Asking
   * `can('manage', 'Order')` with the bare string would answer `true` here.
   */
  it('từ chối sub-order của gian hàng khác dù truy vấn có trả hàng về', async () => {
    vi.mocked(repo.findOneByCode!).mockResolvedValue(row({ vendorId: VENDOR_B }));

    await expect(service.getOrder(CODE, staff)).rejects.toBeInstanceOf(VendorOrderNotFoundError);
  });

  it('trả 404 khi không có sub-order nào mang mã đó', async () => {
    vi.mocked(repo.findOneByCode!).mockResolvedValue(null);

    await expect(service.getOrder(CODE, staff)).rejects.toBeInstanceOf(VendorOrderNotFoundError);
  });

  describe('xác nhận đơn', () => {
    it('gọi lại nguyên hàm của SubOrderLifecycleService thay vì tự ghi trạng thái', async () => {
      await service.confirmOrder(CODE, staff);

      expect(lifecycle.confirmSubOrder).toHaveBeenCalledWith(SUB_ORDER_ID);
      expect(repo.advanceStatus).not.toHaveBeenCalled();
    });

    it.each(['CONFIRMED', 'PACKING', 'SHIPPING', 'DELIVERED', 'CANCELLED'] as const)(
      'từ chối xác nhận khi đơn đang ở %s và không ghi lịch sử',
      async (status) => {
        vi.mocked(repo.findOneByCode!).mockResolvedValue(row({ status }));

        await expect(service.confirmOrder(CODE, staff)).rejects.toBeInstanceOf(
          VendorOrderTransitionError,
        );
        expect(lifecycle.confirmSubOrder).not.toHaveBeenCalled();
        expect(repo.recordHistory).not.toHaveBeenCalled();
      },
    );
  });

  describe('đóng gói', () => {
    it('chuyển CONFIRMED sang PACKING và ghi đúng một dòng lịch sử', async () => {
      vi.mocked(repo.findOneByCode!).mockResolvedValue(row({ status: 'CONFIRMED' }));
      vi.mocked(repo.advanceStatus!).mockResolvedValue(subOrder({ status: 'PACKING' }));

      await service.startPacking(CODE, staff);

      expect(repo.advanceStatus).toHaveBeenCalledWith(
        VENDOR_A,
        SUB_ORDER_ID,
        'CONFIRMED',
        'PACKING',
        {},
        expect.any(Date),
        dummyTx,
      );
      expect(repo.recordHistory).toHaveBeenCalledTimes(1);
      expect(vi.mocked(repo.recordHistory!).mock.calls[0]?.[0]).toMatchObject({
        subOrderId: SUB_ORDER_ID,
        vendorId: VENDOR_A,
        fromStatus: 'CONFIRMED',
        toStatus: 'PACKING',
        actorType: 'VENDOR',
      });
    });

    it.each(['AWAITING_CONFIRMATION', 'PACKING', 'SHIPPING', 'COMPLETED', 'RETURNED'] as const)(
      'từ chối đóng gói khi đơn đang ở %s và không ghi lịch sử',
      async (status) => {
        vi.mocked(repo.findOneByCode!).mockResolvedValue(row({ status }));

        await expect(service.startPacking(CODE, staff)).rejects.toBeInstanceOf(
          VendorOrderTransitionError,
        );
        expect(repo.advanceStatus).not.toHaveBeenCalled();
        expect(repo.recordHistory).not.toHaveBeenCalled();
      },
    );
  });

  describe('bàn giao vận đơn', () => {
    beforeEach(() => {
      vi.mocked(repo.findOneByCode!).mockResolvedValue(row({ status: 'PACKING' }));
      vi.mocked(repo.advanceStatus!).mockResolvedValue(subOrder({ status: 'SHIPPING' }));
    });

    it('cập nhật vận đơn đã có sang PICKED, không tạo vận đơn mới', async () => {
      await service.handOver(CODE, {}, staff);

      expect(repo.markShipmentPicked).toHaveBeenCalledWith(
        VENDOR_A,
        SHIPMENT_ID,
        undefined,
        expect.any(Date),
        dummyTx,
      );
      expect(repo.recordHistory).toHaveBeenCalledTimes(1);
    });

    it('đặt shippedAt khi chuyển sang SHIPPING', async () => {
      await service.handOver(CODE, {}, staff);

      expect(vi.mocked(repo.advanceStatus!).mock.calls[0]?.[4]).toMatchObject({
        shippedAt: expect.any(Date) as Date,
      });
    });

    /*
     * Handover is the only step off `READY_TO_PICK`. Any other shipping status means the courier has
     * already moved the package, and a handover from the shop would rewind it.
     */
    it.each(['PICKED', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED'] as const)(
      'từ chối bàn giao khi vận đơn đang ở %s và không ghi lịch sử',
      async (shippingStatus) => {
        vi.mocked(repo.findShipment!).mockResolvedValue(shipment({ shippingStatus }));

        await expect(service.handOver(CODE, {}, staff)).rejects.toBeInstanceOf(
          VendorOrderTransitionError,
        );
        expect(repo.advanceStatus).not.toHaveBeenCalled();
        expect(repo.recordHistory).not.toHaveBeenCalled();
      },
    );

    it.each(['AWAITING_CONFIRMATION', 'CONFIRMED', 'SHIPPING', 'CANCELLED'] as const)(
      'từ chối bàn giao khi đơn đang ở %s và không ghi lịch sử',
      async (status) => {
        vi.mocked(repo.findOneByCode!).mockResolvedValue(row({ status }));

        await expect(service.handOver(CODE, {}, staff)).rejects.toBeInstanceOf(
          VendorOrderTransitionError,
        );
        expect(repo.recordHistory).not.toHaveBeenCalled();
      },
    );

    it('báo lỗi rõ ràng khi sub-order chưa có vận đơn', async () => {
      vi.mocked(repo.findShipment!).mockResolvedValue(null);

      await expect(service.handOver(CODE, {}, staff)).rejects.toBeInstanceOf(
        VendorOrderShipmentMissingError,
      );
      expect(repo.recordHistory).not.toHaveBeenCalled();
    });
  });

  describe('duyệt yêu cầu huỷ', () => {
    it('gọi lại nguyên hàm reviewCancelRequest, không tự bù trừ tồn kho', async () => {
      await service.reviewCancellation(CODE, { approved: true }, staff);

      expect(lifecycle.reviewCancelRequest).toHaveBeenCalledWith(SUB_ORDER_ID, { approved: true });
      expect(repo.advanceStatus).not.toHaveBeenCalled();
      expect(repo.recordHistory).not.toHaveBeenCalled();
    });

    it('không chạm tới sub-order của gian hàng khác', async () => {
      vi.mocked(repo.findOneByCode!).mockResolvedValue(row({ vendorId: VENDOR_B }));

      await expect(
        service.reviewCancellation(CODE, { approved: true }, staff),
      ).rejects.toBeInstanceOf(VendorOrderNotFoundError);
      expect(lifecycle.reviewCancelRequest).not.toHaveBeenCalled();
    });
  });

  describe('thống kê', () => {
    it('trả đủ mười trạng thái, trạng thái không có đơn là 0', async () => {
      vi.mocked(repo.countByStatus!).mockResolvedValue([
        { status: 'AWAITING_CONFIRMATION', total: 4 },
        { status: 'DELIVERED', total: 2 },
      ]);
      vi.mocked(repo.countOverdueConfirmations!).mockResolvedValue(1);

      const stats = await service.getStats(staff);

      expect(stats.byStatus.AWAITING_CONFIRMATION).toBe(4);
      expect(stats.byStatus.DELIVERED).toBe(2);
      expect(stats.byStatus.CANCELLED).toBe(0);
      expect(Object.keys(stats.byStatus)).toHaveLength(10);
      expect(stats.total).toBe(6);
      expect(stats.overdueConfirmationCount).toBe(1);
    });
  });

  describe('receiveReturn (DR-0057)', () => {
    it('routes a sub-order with an open retrieval to the dispute desk', async () => {
      vi.mocked(retrievals.hasOpenRetrieval as never as () => Promise<boolean>).mockResolvedValue(
        true,
      );
      await service.receiveReturn(CODE, { condition: 'MISMATCH', note: 'Sai hàng' }, staff);
      expect(retrievals.receive).toHaveBeenCalledWith(
        SUB_ORDER_ID,
        'MISMATCH',
        { kind: 'VENDOR', userId: staff.id },
        'Sai hàng',
      );
      expect(returns.receiveRtoParcel).not.toHaveBeenCalled();
    });

    it('treats any other return as a failed-delivery parcel', async () => {
      await service.receiveReturn(CODE, { condition: 'RESELLABLE' }, staff);
      expect(returns.receiveRtoParcel).toHaveBeenCalledWith(SUB_ORDER_ID, 'RESELLABLE');
      expect(retrievals.receive).not.toHaveBeenCalled();
    });

    it('refuses a mismatch on a failed-delivery parcel', async () => {
      await expect(
        service.receiveReturn(CODE, { condition: 'MISMATCH' }, staff),
      ).rejects.toBeInstanceOf(VendorOrderTransitionError);
    });
  });
});
