import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import { CarrierReconciliationService } from '@/modules/logistics/services/carrier-reconciliation.service.js';
import type { FinancialLedgerService } from '@/modules/payments/ledger/financial-ledger.service.js';

describe('CarrierReconciliationService (TDD)', () => {
  let service: CarrierReconciliationService;
  let mockTxManager: Partial<TransactionManager>;
  let mockLedgerService: Partial<FinancialLedgerService>;

  const reconciliationId = '77777777-7777-7777-7777-777777777777';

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
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([
            {
              id: reconciliationId,
              reconciliationCode: 'REC-GHTK-20261023-01',
              carrierCode: 'GHTK',
              direction: 'FORWARD',
              totalShipmentsCount: 2,
              totalCodCollectedMinor: 450000,
              totalShippingFeeDeductedMinor: 50000,
              netExpectedPayoutMinor: 400000,
              status: 'MATCHED',
            },
          ]),
        }),
      }),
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
      recordCarrierReconciliationSettlement: vi.fn().mockResolvedValue(undefined),
    };

    service = new CarrierReconciliationService(
      mockTxManager as TransactionManager,
      mockLedgerService as FinancialLedgerService,
    );
  });

  it('tạo bảng kê đối soát COD: gom đúng các đơn đã DELIVERED + COLLECTED chưa đối soát', async () => {
    const mockDeliveredShipments = [
      {
        id: 'ship-1',
        carrierCode: 'GHTK',
        direction: 'FORWARD',
        shippingStatus: 'DELIVERED',
        codStatus: 'COLLECTED',
        codAmountMinor: 200000,
        shippingFeeMinor: 25000,
        reconciliationId: null,
      },
      {
        id: 'ship-2',
        carrierCode: 'GHTK',
        direction: 'FORWARD',
        shippingStatus: 'DELIVERED',
        codStatus: 'COLLECTED',
        codAmountMinor: 250000,
        shippingFeeMinor: 25000,
        reconciliationId: null,
      },
    ];

    mockTx.select.mockImplementationOnce(() => createMockDbQuery(mockDeliveredShipments));

    const result = await service.generateCarrierReconciliationBatch('GHTK');

    expect(result.carrierCode).toBe('GHTK');
    expect(result.totalShipmentsCount).toBe(2);
    expect(result.totalCodCollectedMinor).toBe(450000);
    expect(result.totalShippingFeeDeductedMinor).toBe(50000);
    expect(result.netExpectedPayoutMinor).toBe(400000);
  });

  it('tất toán kỳ đối soát (Settle): ghi nhận tiền về tài khoản sàn và bút toán kết chuyển Escrow', async () => {
    const mockRecon = {
      id: reconciliationId,
      reconciliationCode: 'REC-GHTK-20261023-01',
      carrierCode: 'GHTK',
      direction: 'FORWARD',
      totalShipmentsCount: 2,
      totalCodCollectedMinor: 450000,
      totalShippingFeeDeductedMinor: 50000,
      netExpectedPayoutMinor: 400000,
      actualReceivedAmountMinor: 0,
      discrepancyAmountMinor: 0,
      status: 'MATCHED',
    };

    // 1. Query reconciliation
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockRecon]));

    // 2. Query shipments joined with subOrder and order
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          shipment: { id: 'ship-1', codAmountMinor: 200000, trackingCode: 'GHTK-01' },
          subOrder: { id: 'sub-1', vendorId: 'vendor-1' },
          order: { id: 'ord-1', buyerId: 'buyer-1' },
        },
        {
          shipment: { id: 'ship-2', codAmountMinor: 250000, trackingCode: 'GHTK-02' },
          subOrder: { id: 'sub-2', vendorId: 'vendor-2' },
          order: { id: 'ord-2', buyerId: 'buyer-2' },
        },
      ]),
    );

    let updatedReconSet: any = null;
    mockTx.update.mockImplementation(() => ({
      set: vi.fn().mockImplementation((val) => {
        updatedReconSet = val;
        return {
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([{ ...mockRecon, ...val }]),
            execute: vi.fn().mockResolvedValue([]),
          }),
        };
      }),
    }));

    const result = await service.settleCarrierReconciliation(reconciliationId, {
      actualReceivedAmountMinor: 400000,
      bankTransferReference: 'VIB-FT-99887766',
      notes: 'Nhà xe chuyển khoản đúng khớp 100%',
    });

    // Trạng thái chuyển thành SETTLED
    expect(updatedReconSet.status).toBe('SETTLED');
    expect(updatedReconSet.bankTransferReference).toBe('VIB-FT-99887766');

    // Gọi bút toán kế toán đối soát
    expect(mockLedgerService.recordCarrierReconciliationSettlement).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        reconciliation: expect.objectContaining({
          id: reconciliationId,
        }),
      }),
    );
  });
});
