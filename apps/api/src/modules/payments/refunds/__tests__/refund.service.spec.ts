import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AppConfig } from '@/config/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';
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
      { storage: {} } as unknown as AppConfig,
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
      deliveredAt: new Date(),
      payableMinor: 150000,
    };

    const mockOrder = {
      id: orderId,
      orderCode: 'OCOP-MASTER-01',
      buyerId: userId,
      selectedPaymentMethod: 'COD',
    };

    mockTx.select.mockImplementation(() => ({
      from: vi.fn().mockImplementation((table: any) => {
        if (table === schema.subOrders) return createMockDbQuery([mockSubOrder]);
        if (table === schema.orders) return createMockDbQuery([mockOrder]);
        if (table === schema.refunds) return createMockDbQuery([]);
        return createMockDbQuery([]);
      }),
    }));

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
      deliveredAt: new Date(),
      payableMinor: 200000,
    };

    const mockOrder = {
      id: orderId,
      orderCode: 'OCOP-MASTER-02',
      buyerId: userId,
      selectedPaymentMethod: 'COD',
    };

    mockTx.select.mockImplementation(() => ({
      from: vi.fn().mockImplementation((table: any) => {
        if (table === schema.subOrders) return createMockDbQuery([mockSubOrder]);
        if (table === schema.orders) return createMockDbQuery([mockOrder]);
        if (table === schema.refunds) return createMockDbQuery([]);
        return createMockDbQuery([]);
      }),
    }));

    const insertedVouchers: any[] = [];
    const insertedRefunds: any[] = [];
    const insertedNotifications: any[] = [];

    mockTx.insert.mockImplementation((table: any) => ({
      values: vi.fn().mockImplementation((val) => {
        let generatedId = 'gen-uuid-1';
        if (table === schema.platformVouchers) {
          insertedVouchers.push(val);
          generatedId = 'vchr-uuid-refund-1';
        } else if (table === schema.refunds) {
          insertedRefunds.push(val);
          generatedId = 'rfd-2';
        } else if (table === schema.userNotifications) {
          insertedNotifications.push(val);
        }

        return {
          returning: vi.fn().mockResolvedValue([{ id: generatedId, ...val }]),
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

    // 1. Kiểm tra bản ghi Voucher Toàn Sàn được tạo
    expect(insertedVouchers.length).toBe(1);
    expect(insertedVouchers[0].discountValue).toBe(200000);
    expect(insertedVouchers[0].voucherScope).toBe('ORDER_DISCOUNT');
    expect(insertedVouchers[0].code).toMatch(/^RFD-[A-Z0-9]+-DRY-01$/);
    expect(insertedVouchers[0].isActive).toBe(true);

    // 2. Kiểm tra bản ghi Refund liên kết với voucherId
    expect(insertedRefunds.length).toBe(1);
    expect(insertedRefunds[0].refundDestinationType).toBe('PLATFORM_VOUCHER');
    expect(insertedRefunds[0].status).toBe('SUCCEEDED');
    expect(insertedRefunds[0].voucherId).toBe('vchr-uuid-refund-1');

    // 3. Kiểm tra thông báo có link tới Kho Voucher
    expect(insertedNotifications.length).toBe(1);
    expect(insertedNotifications[0].actionType).toBe('USE_VOUCHER');
    expect(insertedNotifications[0].actionLink).toBe('/profile/vouchers');
    expect(insertedNotifications[0].content).toContain(insertedVouchers[0].code);

    expect(mockLedgerService.recordCustomerRefundOut).toHaveBeenCalled();
  });

  it('Chỉ cho phép gửi yêu cầu 1 lần: chặn nếu đã có yêu cầu hoàn tiền đang xử lý hoặc thành công', async () => {
    const mockSubOrder = {
      id: subOrderId,
      orderId,
      vendorId,
      subOrderCode: 'OCOP-SUB-TEST-03',
      status: 'DELIVERED',
      escrowStatus: 'HOLDING',
      deliveredAt: new Date(),
      payableMinor: 200000,
    };

    const mockOrder = {
      id: orderId,
      orderCode: 'OCOP-MASTER-03',
      buyerId: userId,
      selectedPaymentMethod: 'COD',
    };

    const existingRefund = {
      id: 'existing-rfd-1',
      status: 'PROCESSING',
      subOrderId,
    };

    mockTx.select.mockImplementation(() => ({
      from: vi.fn().mockImplementation((table: any) => {
        if (table === schema.subOrders) return createMockDbQuery([mockSubOrder]);
        if (table === schema.orders) return createMockDbQuery([mockOrder]);
        if (table === schema.refunds) return createMockDbQuery([existingRefund]);
        return createMockDbQuery([]);
      }),
    }));

    await expect(
      service.requestRefund(userId, {
        subOrderId,
        reason: 'GOODS_RETURNED',
        isReturnRequired: true,
        refundDestinationType: 'PLATFORM_VOUCHER',
        description: 'Đã gửi yêu cầu rồi nhưng bấm gửi tiếp',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('Chặn gửi yêu cầu khi đơn hàng đã hoàn tiền hoặc đã tranh chấp (trạng thái không hợp lệ)', async () => {
    const mockSubOrder = {
      id: subOrderId,
      orderId,
      vendorId,
      subOrderCode: 'OCOP-SUB-TEST-04',
      status: 'RETURNED',
      escrowStatus: 'REFUNDED',
      payableMinor: 200000,
    };

    const mockOrder = {
      id: orderId,
      orderCode: 'OCOP-MASTER-04',
      buyerId: userId,
      selectedPaymentMethod: 'COD',
    };

    mockTx.select.mockImplementation(() => ({
      from: vi.fn().mockImplementation((table: any) => {
        if (table === schema.subOrders) return createMockDbQuery([mockSubOrder]);
        if (table === schema.orders) return createMockDbQuery([mockOrder]);
        if (table === schema.refunds) return createMockDbQuery([]);
        return createMockDbQuery([]);
      }),
    }));

    await expect(
      service.requestRefund(userId, {
        subOrderId,
        reason: 'GOODS_RETURNED',
        isReturnRequired: true,
        refundDestinationType: 'PLATFORM_VOUCHER',
        description: 'Đơn đã RETURNED nhưng cố tình gửi thêm request',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
