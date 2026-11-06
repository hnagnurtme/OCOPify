import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import { EscrowSchedulerService } from '@/modules/payments/escrow/escrow-scheduler.service.js';
import type { FinancialLedgerService } from '@/modules/payments/ledger/financial-ledger.service.js';

describe('EscrowSchedulerService - 4-Gate Payout Engine (TDD)', () => {
  let service: EscrowSchedulerService;
  let mockTxManager: Partial<TransactionManager>;
  let mockLedgerService: Partial<FinancialLedgerService>;

  const subOrderId = 'sub-order-1';
  const orderId = 'order-1';
  const vendorId = 'vendor-1';

  const createMockDbQuery = (data: unknown) => {
    const list = Array.isArray(data) ? data : [data];
    const chain: any = {
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockImplementation(() => Promise.resolve(list)),
      returning: vi.fn().mockImplementation(() => Promise.resolve(list)),
      execute: vi.fn().mockImplementation(() => Promise.resolve(list)),
      then: (resolve: any, reject: any) => Promise.resolve(list).then(resolve, reject),
    };
    return chain;
  };

  let mockTx: any;

  beforeEach(() => {
    mockTx = {
      select: vi.fn(),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([]),
            execute: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
    };

    mockTxManager = {
      runAsAdmin: vi.fn().mockImplementation((_tag: string, cb: (tx: Tx) => Promise<unknown>) => {
        return cb(mockTx as unknown as Tx);
      }),
    };

    mockLedgerService = {
      recordSubOrderEscrowRelease: vi.fn().mockResolvedValue(undefined),
      recordVendorPayout: vi.fn().mockResolvedValue(undefined),
    };

    service = new EscrowSchedulerService(
      mockTxManager as TransactionManager,
      mockLedgerService as FinancialLedgerService,
    );
  });

  it('Gate 2 (COD): chặn giải ngân nếu tiền COD chưa đối soát tất toán (reconciliation chưa SETTLED)', async () => {
    const deliveredAt = new Date(Date.now() - 80 * 3600 * 1000); // Đã giao 80h trước (> 72h)

    const mockRow = {
      subOrder: {
        id: subOrderId,
        orderId,
        vendorId,
        subOrderCode: 'OCOP-SUB-01',
        status: 'DELIVERED',
        escrowStatus: 'HOLDING',
        payoutStatus: 'HOLDING',
        deliveredAt,
        payableMinor: 200000,
        vendorNetEarningMinor: 184000,
      },
      order: {
        id: orderId,
        orderCode: 'OCOP-MASTER-01',
        buyerId: 'buyer-1',
        selectedPaymentMethod: 'COD',
      },
      shipment: {
        id: 'ship-1',
        shippingStatus: 'DELIVERED',
        codStatus: 'COLLECTED',
        codAmountMinor: 200000,
        reconciliationId: null, // Chưa vào đợt đối soát nào!
      },
      reconciliation: null,
    };

    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockRow]));

    const result = await service.processEligiblePayouts({ bypassTimeLock: false });

    // Gate 2 bị chặn -> Không giải ngân
    expect(result.settledSubOrderCodes).toHaveLength(0);
    expect(mockLedgerService.recordSubOrderEscrowRelease).not.toHaveBeenCalled();
    expect(mockLedgerService.recordVendorPayout).not.toHaveBeenCalled();
  });

  it('Gate 3 (Time-lock 72h): chặn giải ngân nếu chưa đủ 72 giờ và không có cờ bypass', async () => {
    const deliveredAt = new Date(Date.now() - 24 * 3600 * 1000); // Mới giao 24h trước (< 72h)

    const mockRow = {
      subOrder: {
        id: subOrderId,
        orderId,
        vendorId,
        subOrderCode: 'OCOP-SUB-02',
        status: 'DELIVERED',
        escrowStatus: 'HOLDING',
        payoutStatus: 'HOLDING',
        deliveredAt,
        payableMinor: 200000,
        vendorNetEarningMinor: 184000,
      },
      order: {
        id: orderId,
        orderCode: 'OCOP-MASTER-02',
        buyerId: 'buyer-1',
        selectedPaymentMethod: 'COD',
      },
      shipment: {
        id: 'ship-2',
        shippingStatus: 'DELIVERED',
        codStatus: 'COLLECTED',
        codAmountMinor: 200000,
        reconciliationId: 'recon-1',
      },
      reconciliation: {
        id: 'recon-1',
        status: 'SETTLED', // Đã đối soát xong
      },
    };

    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockRow]));

    const result = await service.processEligiblePayouts({ bypassTimeLock: false });

    // Gate 3 chưa đủ 72h -> Bị chặn
    expect(result.settledSubOrderCodes).toHaveLength(0);
    expect(mockLedgerService.recordSubOrderEscrowRelease).not.toHaveBeenCalled();
  });

  it('Khi cả 4 Gate thỏa mãn: đặt ELIGIBLE, không giải ngân và không ghi sổ cái', async () => {
    const deliveredAt = new Date(Date.now() - 75 * 3600 * 1000); // 75h trước (> 72h)

    const mockRow = {
      subOrder: {
        id: subOrderId,
        orderId,
        vendorId,
        subOrderCode: 'OCOP-SUB-03',
        status: 'DELIVERED',
        escrowStatus: 'HOLDING',
        payoutStatus: 'HOLDING',
        deliveredAt,
        payableMinor: 200000,
        vendorNetEarningMinor: 184000,
      },
      order: {
        id: orderId,
        orderCode: 'OCOP-MASTER-03',
        buyerId: 'buyer-1',
        selectedPaymentMethod: 'COD',
      },
      shipment: {
        id: 'ship-3',
        shippingStatus: 'DELIVERED',
        codStatus: 'COLLECTED',
        codAmountMinor: 200000,
        reconciliationId: 'recon-1',
      },
      reconciliation: {
        id: 'recon-1',
        status: 'SETTLED',
      },
    };

    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockRow]));

    let updatedSubOrderSet: any = null;
    mockTx.update.mockImplementation(() => ({
      set: vi.fn().mockImplementation((val) => {
        updatedSubOrderSet = val;
        return {
          where: vi.fn().mockReturnValue({
            execute: vi.fn().mockResolvedValue([]),
          }),
        };
      }),
    }));

    const result = await service.processEligiblePayouts({ bypassTimeLock: false });

    // Cả 4 Gate ĐẠT!
    expect(result.settledSubOrderCodes).toContain('OCOP-SUB-03');
    expect(updatedSubOrderSet.payoutStatus).toBe('ELIGIBLE');
    expect(updatedSubOrderSet.escrowStatus).toBeUndefined();

    // Tiền chỉ rời escrow qua kỳ chi trả của kế toán (DR-0052)
    expect(mockLedgerService.recordSubOrderEscrowRelease).not.toHaveBeenCalled();
    expect(mockLedgerService.recordVendorPayout).not.toHaveBeenCalled();
  });

  const completedRow = (overrides: { escrowStatus?: string } = {}) => ({
    subOrder: {
      id: subOrderId,
      orderId,
      vendorId,
      subOrderCode: 'OCOP-SUB-04',
      status: 'COMPLETED', // Khách đã bấm "Đã nhận & Hài lòng"
      escrowStatus: overrides.escrowStatus ?? 'HOLDING',
      payoutStatus: 'HOLDING',
      deliveredAt: new Date(Date.now() - 1 * 3600 * 1000), // Mới giao 1h trước (< 72h)
      payableMinor: 120000,
      vendorNetEarningMinor: 69000,
    },
    order: {
      id: orderId,
      orderCode: 'OCOP-MASTER-04',
      buyerId: 'buyer-1',
      selectedPaymentMethod: 'VNPAY',
    },
    shipment: null,
    reconciliation: null,
  });

  it('Khách đã xác nhận (COMPLETED): bỏ qua cổng 72h, đặt ELIGIBLE', async () => {
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([completedRow()]));
    mockTx.update.mockImplementation(() => ({
      set: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue([]) }),
    }));

    const result = await service.processEligiblePayouts({ bypassTimeLock: false });

    expect(result.settledSubOrderCodes).toContain('OCOP-SUB-04');
    expect(mockLedgerService.recordSubOrderEscrowRelease).not.toHaveBeenCalled();
    expect(mockLedgerService.recordVendorPayout).not.toHaveBeenCalled();
  });

  it('Khách đã xác nhận nhưng escrow FROZEN (tranh chấp): vẫn chặn giải ngân', async () => {
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([completedRow({ escrowStatus: 'FROZEN' })]),
    );

    const result = await service.processEligiblePayouts({ bypassTimeLock: false });

    expect(result.settledSubOrderCodes).toHaveLength(0);
    expect(mockLedgerService.recordSubOrderEscrowRelease).not.toHaveBeenCalled();
  });
});
