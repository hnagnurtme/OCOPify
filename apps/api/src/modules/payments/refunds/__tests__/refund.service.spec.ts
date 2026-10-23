import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { FinancialLedgerService } from '@/modules/payments/ledger/financial-ledger.service.js';
import { RefundService } from '@/modules/payments/refunds/refund.service.js';

describe('RefundService - Refund Only vs Return & Refund (TDD)', () => {
  let service: RefundService;
  let mockTxManager: Partial<TransactionManager>;
  let mockLedgerService: Partial<FinancialLedgerService>;

  const userId = 'buyer-uuid-1';
  const subOrderId = 'sub-order-uuid-1';
  const orderId = 'order-uuid-1';
  const vendorId = 'vendor-uuid-1';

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
          returning: vi.fn().mockImplementation((val) =>
            Promise.resolve([
              {
                id: 'refund-uuid-1',
                refundCode: 'RFD-OCOP-01',
                status: 'PROCESSING',
                amountMinor: 150000,
              },
            ]),
          ),
          execute: vi.fn().mockResolvedValue([]),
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
      recordCustomerRefundOut: vi.fn().mockResolvedValue(undefined),
    };

    service = new RefundService(
      mockTxManager as TransactionManager,
      mockLedgerService as FinancialLedgerService,
    );
  });

  it('Refund Only (Hàng tươi sống hư hỏng): không yêu cầu chuyển hoàn kiện hàng, đóng băng Escrow', async () => {
    const mockSubOrder = {
      id: subOrderId,
      orderId,
      vendorId,
      subOrderCode: 'OCOP-SUB-FRESH-01',
      status: 'DELIVERED',
      escrowStatus: 'HOLDING',
      payableMinor: 150000,
    };

    const mockOrder = {
      id: orderId,
      orderCode: 'OCOP-MASTER-01',
      buyerId: userId,
      selectedPaymentMethod: 'COD',
    };

    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockSubOrder]));
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockOrder]));

    let insertedRefundData: any = null;
    mockTx.insert.mockImplementation(() => ({
      values: vi.fn().mockImplementation((val) => {
        insertedRefundData = val;
        return {
          returning: vi.fn().mockResolvedValue([{ id: 'rfd-1', ...val }]),
          execute: vi.fn().mockResolvedValue([]),
        };
      }),
    }));

    const result = await service.requestRefund(userId, {
      subOrderId,
      reason: 'PERISHABLE_DAMAGED',
      isReturnRequired: false, // Refund Only
      refundDestinationType: 'BANK_ACCOUNT',
      bankAccount: {
        bankCode: 'VCB',
        bankName: 'Vietcombank',
        accountNumber: '0123456789',
        accountHolderName: 'NGUYEN VAN A',
        saveForFuture: true,
      },
      description: 'Dâu tây bị dập nát khi nhận hàng',
    });

    // 1. Kiểm tra cờ isReturnRequired = false (Refund Only)
    expect(insertedRefundData.isReturnRequired).toBe(false);
    expect(insertedRefundData.reason).toBe('PERISHABLE_DAMAGED');
    expect(insertedRefundData.refundBankSnapshot.accountNumberMasked).toBeDefined();

    // 2. Kiểm tra đóng băng quỹ Escrow
    expect(mockTx.update).toHaveBeenCalled();
  });

  it('Hoàn tiền 100% bằng Voucher Toàn Sàn (VOUCHER): Hoàn tức thì SUCCEEDED và ghi nhận sổ cái', async () => {
    const mockSubOrder = {
      id: subOrderId,
      orderId,
      vendorId,
      subOrderCode: 'OCOP-SUB-DRY-01',
      status: 'DELIVERED',
      escrowStatus: 'HOLDING',
      payableMinor: 200000,
    };

    const mockOrder = {
      id: orderId,
      orderCode: 'OCOP-MASTER-02',
      buyerId: userId,
      selectedPaymentMethod: 'COD',
    };

    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockSubOrder]));
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([mockOrder]));

    let insertedRefundData: any = null;
    mockTx.insert.mockImplementation(() => ({
      values: vi.fn().mockImplementation((val) => {
        insertedRefundData = val;
        return {
          returning: vi.fn().mockResolvedValue([{ id: 'rfd-2', ...val }]),
          execute: vi.fn().mockResolvedValue([]),
        };
      }),
    }));

    const result = await service.requestRefund(userId, {
      subOrderId,
      reason: 'GOODS_RETURNED',
      isReturnRequired: true,
      refundDestinationType: 'PLATFORM_VOUCHER',
      description: 'Đổi ý không dùng, muốn nhận Voucher mua sản phẩm khác',
    });

    expect(insertedRefundData.refundDestinationType).toBe('PLATFORM_VOUCHER');
    expect(insertedRefundData.status).toBe('SUCCEEDED');
    expect(mockLedgerService.recordCustomerRefundOut).toHaveBeenCalled();
  });
});
