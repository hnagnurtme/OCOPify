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
      for: vi.fn().mockImplementation(() => Promise.resolve(list)),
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
      execute: vi.fn().mockResolvedValue([]),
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
        if (table === schema.disputes) return createMockDbQuery([{ total: 0 }]);
        return createMockDbQuery([]);
      }),
    }));

    const insertedByTable = new Map<any, any[]>();
    mockTx.insert.mockImplementation((table: any) => ({
      values: vi.fn().mockImplementation((val) => {
        const list = insertedByTable.get(table) ?? [];
        list.push(val);
        insertedByTable.set(table, list);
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

    const insertedRefundData = insertedByTable.get(schema.refunds)?.[0];
    const insertedDisputes = insertedByTable.get(schema.disputes) ?? [];

    // 1. Kiểm tra cờ isReturnRequired = false (Refund Only) và mở hồ sơ dispute
    expect(result).toBeDefined();
    expect(insertedRefundData.isReturnRequired).toBe(false);
    expect(insertedRefundData.reason).toBe('PERISHABLE_DAMAGED');
    expect(insertedRefundData.status).toBe('PROCESSING');
    expect(insertedRefundData.refundBankSnapshot.accountNumberMasked).toBeDefined();
    expect(insertedDisputes.length).toBe(1);
    expect(insertedDisputes[0].reasonCode).toBe('DAMAGED');

    // 2. Kiểm tra đóng băng quỹ Escrow
    expect(mockTx.update).toHaveBeenCalled();
  });

  it('Hoàn tiền bằng Voucher Toàn Sàn (PLATFORM_VOUCHER): không cấp ngay khi gửi request, đóng băng Escrow và mở dispute chờ duyệt', async () => {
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
        if (table === schema.disputes) return createMockDbQuery([{ total: 0 }]);
        return createMockDbQuery([]);
      }),
    }));

    const insertedVouchers: any[] = [];
    const insertedRefunds: any[] = [];
    const insertedDisputes: any[] = [];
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
        } else if (table === schema.disputes) {
          insertedDisputes.push(val);
          generatedId = 'dsp-2';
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

    // 1. Tuyệt đối KHÔNG cấp voucher, KHÔNG ghi sổ cái, KHÔNG gửi thông báo hoàn tất khi mới gửi request
    expect(result).toBeDefined();
    expect(insertedVouchers.length).toBe(0);
    expect(insertedNotifications.length).toBe(0);
    expect(mockLedgerService.recordCustomerRefundOut).not.toHaveBeenCalled();

    // 2. Bản ghi Refund chờ duyệt (PROCESSING), giữ đích PLATFORM_VOUCHER và chưa gắn voucherId
    expect(insertedRefunds.length).toBe(1);
    expect(insertedRefunds[0].refundDestinationType).toBe('PLATFORM_VOUCHER');
    expect(insertedRefunds[0].provider).toBe('VOUCHER');
    expect(insertedRefunds[0].status).toBe('PROCESSING');
    expect(insertedRefunds[0].voucherId).toBeNull();
    expect(insertedRefunds[0].processedAt).toBeNull();

    // 3. Mở hồ sơ dispute và đóng băng Escrow
    expect(insertedDisputes.length).toBe(1);
    expect(insertedDisputes[0].reasonCode).toBe('WRONG_ITEM');
    expect(mockTx.update).toHaveBeenCalled();
    const updatedSet = mockTx.update.mock.results[0]?.value.set.mock.calls[0]?.[0];
    expect(updatedSet).toMatchObject({ status: 'DISPUTED', escrowStatus: 'FROZEN' });
  });

  it('resolveDisputeInTx (approved = true, PLATFORM_VOUCHER toàn phần): sinh voucher 100%, ghi sổ cái và gửi thông báo USE_VOUCHER', async () => {
    const mockRefund = {
      id: 'rfd-voucher-full',
      refundCode: 'RFD-FULL-01',
      orderId,
      subOrderId,
      buyerId: userId,
      vendorId,
      amountMinor: 200000,
      reason: 'QUALITY_DISPUTE',
      status: 'PROCESSING',
      isReturnRequired: false,
      refundDestinationType: 'PLATFORM_VOUCHER',
      voucherId: null,
      provider: 'VOUCHER',
      notes: 'Sản phẩm bị mốc',
    };
    const mockSubOrder = {
      id: subOrderId,
      orderId,
      vendorId,
      subOrderCode: 'OCOP-SUB-DRY-01',
      status: 'DISPUTED',
      escrowStatus: 'FROZEN',
      payableMinor: 200000,
      commissionRateBps: 1000,
    };
    const mockOrder = { id: orderId, orderCode: 'OCOP-MASTER-02', buyerId: userId };

    mockTx.select.mockImplementation(() => ({
      from: vi.fn().mockImplementation((table: any) => {
        if (table === schema.refunds) return createMockDbQuery([mockRefund]);
        if (table === schema.subOrders) return createMockDbQuery([mockSubOrder]);
        if (table === schema.orders) return createMockDbQuery([mockOrder]);
        return createMockDbQuery([]);
      }),
    }));

    const insertedVouchers: any[] = [];
    const insertedNotifications: any[] = [];
    mockTx.insert.mockImplementation((table: any) => ({
      values: vi.fn().mockImplementation((val) => {
        let id = 'gen-id';
        if (table === schema.platformVouchers) {
          insertedVouchers.push(val);
          id = 'vchr-approved-full';
        } else if (table === schema.userNotifications) {
          insertedNotifications.push(val);
        }
        return {
          returning: vi.fn().mockResolvedValue([{ id, ...val }]),
          execute: vi.fn().mockResolvedValue([]),
        };
      }),
    }));

    const updateSets: any[] = [];
    mockTx.update.mockImplementation(() => ({
      set: vi.fn().mockImplementation((vals) => {
        updateSets.push(vals);
        return {
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([{ ...mockRefund, ...vals }]),
            execute: vi.fn().mockResolvedValue([]),
          }),
        };
      }),
    }));

    await service.resolveDisputeInTx(mockTx as unknown as Tx, mockRefund.id, {
      approved: true,
      returnGoods: false,
      notes: 'Đã duyệt hoàn voucher 100%',
    });

    expect(insertedVouchers).toHaveLength(1);
    expect(insertedVouchers[0].discountValue).toBe(200000);
    expect(insertedVouchers[0].usageLimit).toBe(1);
    expect(insertedVouchers[0].code).toMatch(/^RFD-\d{4}-DRY-01$/);
    expect(updateSets[0]).toMatchObject({
      status: 'SUCCEEDED',
      amountMinor: 200000,
      refundScope: 'FULL',
      voucherId: 'vchr-approved-full',
    });
    expect(updateSets[1]).toMatchObject({ status: 'COMPLETED', escrowStatus: 'REFUNDED' });
    expect(insertedNotifications).toHaveLength(1);
    expect(insertedNotifications[0].actionType).toBe('USE_VOUCHER');
    expect(insertedNotifications[0].actionLink).toBe('/profile/vouchers');
    expect(insertedNotifications[0].content).toContain(insertedVouchers[0].code);
    expect(mockLedgerService.recordCustomerRefundOut).toHaveBeenCalledTimes(1);
  });

  it('resolveDisputeInTx (approved = true, PLATFORM_VOUCHER một phần): sinh voucher đúng approvedAmountMinor, giữ escrow HOLDING', async () => {
    const mockRefund = {
      id: 'rfd-voucher-partial',
      refundCode: 'RFD-PART-01',
      orderId,
      subOrderId,
      buyerId: userId,
      vendorId,
      amountMinor: 200000,
      reason: 'QUALITY_DISPUTE',
      status: 'PROCESSING',
      isReturnRequired: false,
      refundDestinationType: 'PLATFORM_VOUCHER',
      voucherId: null,
      provider: 'VOUCHER',
      notes: 'Hỏng 1 phần hộp quà',
    };
    const mockSubOrder = {
      id: subOrderId,
      orderId,
      vendorId,
      subOrderCode: 'OCOP-SUB-PRT-01',
      status: 'DISPUTED',
      escrowStatus: 'FROZEN',
      payableMinor: 200000,
      commissionRateBps: 1000,
    };
    const mockOrder = { id: orderId, orderCode: 'OCOP-MASTER-05', buyerId: userId };

    mockTx.select.mockImplementation(() => ({
      from: vi.fn().mockImplementation((table: any) => {
        if (table === schema.refunds) return createMockDbQuery([mockRefund]);
        if (table === schema.subOrders) return createMockDbQuery([mockSubOrder]);
        if (table === schema.orders) return createMockDbQuery([mockOrder]);
        return createMockDbQuery([]);
      }),
    }));

    const insertedVouchers: any[] = [];
    mockTx.insert.mockImplementation((table: any) => ({
      values: vi.fn().mockImplementation((val) => {
        if (table === schema.platformVouchers) insertedVouchers.push(val);
        return {
          returning: vi.fn().mockResolvedValue([{ id: 'vchr-partial', ...val }]),
          execute: vi.fn().mockResolvedValue([]),
        };
      }),
    }));

    const updateSets: any[] = [];
    mockTx.update.mockImplementation(() => ({
      set: vi.fn().mockImplementation((vals) => {
        updateSets.push(vals);
        return {
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([{ ...mockRefund, ...vals }]),
            execute: vi.fn().mockResolvedValue([]),
          }),
        };
      }),
    }));

    await service.resolveDisputeInTx(mockTx as unknown as Tx, mockRefund.id, {
      approved: true,
      returnGoods: false,
      amountMinor: 80000,
    });

    expect(insertedVouchers).toHaveLength(1);
    expect(insertedVouchers[0].discountValue).toBe(80000);
    expect(insertedVouchers[0].maxDiscountMinor).toBe(80000n);
    expect(updateSets[0]).toMatchObject({
      status: 'SUCCEEDED',
      amountMinor: 80000,
      refundScope: 'PARTIAL',
      voucherId: 'vchr-partial',
    });
    expect(updateSets[1]).toMatchObject({ status: 'COMPLETED', escrowStatus: 'HOLDING' });
    // Hoàn một phần không được chuyển đơn cha sang REFUNDED
    expect(updateSets).toHaveLength(2);
  });

  it('resolveDispute chặn gọi endpoint cũ khi ca đang chờ thu hồi hàng (RETRIEVING)', async () => {
    mockTx.select.mockImplementation(() => ({
      from: vi.fn().mockImplementation((table: any) => {
        if (table === schema.disputes) return createMockDbQuery([{ id: 'dsp-retrieving-1' }]);
        return createMockDbQuery([]);
      }),
    }));

    await expect(service.resolveDispute('rfd-retrieving-1', { approved: true })).rejects.toThrow(
      BadRequestException,
    );
    expect(mockLedgerService.recordCustomerRefundOut).not.toHaveBeenCalled();
  });

  it('resolveDisputeInTx (approved = false, PLATFORM_VOUCHER): không sinh voucher, mở lại escrow HOLDING', async () => {
    const mockRefund = {
      id: 'rfd-voucher-reject',
      refundCode: 'RFD-REJ-01',
      orderId,
      subOrderId,
      buyerId: userId,
      vendorId,
      amountMinor: 200000,
      reason: 'QUALITY_DISPUTE',
      status: 'PROCESSING',
      isReturnRequired: false,
      refundDestinationType: 'PLATFORM_VOUCHER',
      voucherId: null,
      provider: 'VOUCHER',
      notes: 'Không có bằng chứng',
    };
    const mockSubOrder = {
      id: subOrderId,
      orderId,
      vendorId,
      subOrderCode: 'OCOP-SUB-REJ-01',
      status: 'DISPUTED',
      escrowStatus: 'FROZEN',
      payableMinor: 200000,
      commissionRateBps: 1000,
    };
    const mockOrder = { id: orderId, orderCode: 'OCOP-MASTER-06', buyerId: userId };

    mockTx.select.mockImplementation(() => ({
      from: vi.fn().mockImplementation((table: any) => {
        if (table === schema.refunds) return createMockDbQuery([mockRefund]);
        if (table === schema.subOrders) return createMockDbQuery([mockSubOrder]);
        if (table === schema.orders) return createMockDbQuery([mockOrder]);
        return createMockDbQuery([]);
      }),
    }));

    const insertedVouchers: any[] = [];
    mockTx.insert.mockImplementation((table: any) => ({
      values: vi.fn().mockImplementation((val) => {
        if (table === schema.platformVouchers) insertedVouchers.push(val);
        return {
          returning: vi.fn().mockResolvedValue([{ id: 'notif-1', ...val }]),
          execute: vi.fn().mockResolvedValue([]),
        };
      }),
    }));

    const updateSets: any[] = [];
    mockTx.update.mockImplementation(() => ({
      set: vi.fn().mockImplementation((vals) => {
        updateSets.push(vals);
        return {
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([{ ...mockRefund, ...vals }]),
            execute: vi.fn().mockResolvedValue([]),
          }),
        };
      }),
    }));

    await service.resolveDisputeInTx(mockTx as unknown as Tx, mockRefund.id, {
      approved: false,
      notes: 'Bằng chứng không khớp đơn hàng',
    });

    expect(insertedVouchers).toHaveLength(0);
    expect(mockLedgerService.recordCustomerRefundOut).not.toHaveBeenCalled();
    expect(updateSets[0]).toMatchObject({ status: 'FAILED' });
    expect(updateSets[1]).toMatchObject({ status: 'DELIVERED', escrowStatus: 'HOLDING' });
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

  it('resolveDisputeInTx: khách giữ hàng, kiện còn lại đã hoàn tất thì đơn tổng thành COMPLETED', async () => {
    const mockRefund = {
      id: 'rfd-last-package',
      refundCode: 'RFD-LAST-01',
      orderId,
      subOrderId,
      buyerId: userId,
      vendorId,
      amountMinor: 119333,
      status: 'PROCESSING',
      isReturnRequired: false,
      refundDestinationType: 'BANK_ACCOUNT',
      voucherId: null,
      notes: null,
    };
    const subOrderRow = {
      id: subOrderId,
      orderId,
      vendorId,
      subOrderCode: 'OCOP-LAST-P2',
      status: 'DISPUTED',
      escrowStatus: 'FROZEN',
      payableMinor: 119333,
      commissionRateBps: 1000,
    };
    const sibling = { id: 'sub-order-uuid-2', status: 'COMPLETED', escrowStatus: 'RELEASED' };
    const orderRow = {
      id: orderId,
      orderCode: 'OCOP-LAST',
      buyerId: userId,
      status: 'PROCESSING',
      selectedPaymentMethod: 'VNPAY',
    };

    const updates: { table: unknown; values: Record<string, unknown> }[] = [];
    mockTx.update.mockImplementation((table: unknown) => ({
      set: vi.fn().mockImplementation((values: Record<string, unknown>) => {
        updates.push({ table, values });
        if (table === schema.subOrders) Object.assign(subOrderRow, values);
        return {
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([{ ...mockRefund, ...values }]),
          }),
        };
      }),
    }));
    mockTx.select.mockImplementation(() => ({
      from: vi.fn().mockImplementation((table: unknown) => {
        if (table === schema.refunds) return createMockDbQuery([mockRefund]);
        if (table === schema.subOrders) return createMockDbQuery([subOrderRow, sibling]);
        if (table === schema.orders) return createMockDbQuery([orderRow]);
        return createMockDbQuery([]);
      }),
    }));

    await service.resolveDisputeInTx(mockTx as unknown as Tx, mockRefund.id, { approved: true });

    const orderUpdates = updates.filter((u) => u.table === schema.orders);
    expect(orderUpdates).toHaveLength(1);
    expect(orderUpdates[0]?.values).toMatchObject({
      status: 'COMPLETED',
      completedAt: expect.any(Date),
    });
  });
});
