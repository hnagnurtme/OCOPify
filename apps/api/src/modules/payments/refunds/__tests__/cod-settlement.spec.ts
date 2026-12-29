import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AppConfig } from '@/config/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { FinancialLedgerService } from '@/modules/payments/ledger/financial-ledger.service.js';
import { CodRefundNotSettledError } from '@/modules/payments/refunds/cod-settlement.js';
import { RefundService } from '@/modules/payments/refunds/refund.service.js';

/**
 * DR-0067: a complaint on a COD order is approved only after the carrier's
 * reconciliation is settled. The tables are mocks; the settlement SQL itself is
 * covered by `disputes.integration.spec.ts`.
 */
const REFUND = {
  id: 'refund-1',
  refundCode: 'RFD-1',
  orderId: 'order-1',
  subOrderId: 'sub-1',
  buyerId: 'buyer-1',
  vendorId: 'vendor-1',
  amountMinor: 68_000,
  status: 'PROCESSING',
  isReturnRequired: false,
  refundDestinationType: 'BANK_ACCOUNT',
  voucherId: null,
  notes: null,
};
const SUB_ORDER = {
  id: 'sub-1',
  orderId: 'order-1',
  vendorId: 'vendor-1',
  subOrderCode: 'SO-1',
  status: 'DISPUTED',
  escrowStatus: 'FROZEN',
  payableMinor: 68_000,
  commissionRateBps: 400,
};

function build(paymentMethod: string, settled: boolean) {
  const rowsOf = (table: unknown): unknown[] => {
    // `markReturnRequiredInTx` reads the refund joined to its order.
    if (table === schema.refunds) return [{ ...REFUND, paymentMethod }];
    if (table === schema.subOrders) return [SUB_ORDER];
    if (table === schema.orders) {
      return [{ id: 'order-1', orderCode: 'ORD-1', selectedPaymentMethod: paymentMethod }];
    }
    if (table === schema.shipments) return settled ? [{ id: 'ship-1' }] : [];
    return [];
  };
  const updates: Record<string, unknown>[] = [];
  const tx = {
    select: vi.fn(() => ({
      from: vi.fn((table: unknown) => {
        const rows = rowsOf(table);
        const result = Object.assign(Promise.resolve(rows), {
          limit: vi.fn().mockResolvedValue(rows),
          for: vi.fn().mockResolvedValue(rows),
        });
        const where = vi.fn(() => result);
        return { where, innerJoin: vi.fn(() => ({ where })) };
      }),
    })),
    insert: vi.fn(() => ({ values: vi.fn().mockResolvedValue([]) })),
    update: vi.fn(() => ({
      set: vi.fn((values: Record<string, unknown>) => {
        updates.push(values);
        return {
          where: vi.fn(() =>
            Object.assign(Promise.resolve([]), {
              returning: vi.fn().mockResolvedValue([{ ...REFUND, ...values }]),
            }),
          ),
        };
      }),
    })),
  } as unknown as Tx;
  return { tx, updates };
}

describe('COD refunds wait for the carrier settlement (DR-0067)', () => {
  const recordCustomerRefundOut = vi.fn();
  let service: RefundService;

  beforeEach(() => {
    recordCustomerRefundOut.mockReset().mockResolvedValue(undefined);
    const txManager: Partial<TransactionManager> = {};
    const config: Partial<AppConfig> = {};
    service = new RefundService(
      txManager as TransactionManager,
      { recordCustomerRefundOut } as unknown as FinancialLedgerService,
      config as AppConfig,
    );
  });

  it('refuses to approve before settlement and writes nothing', async () => {
    const { tx, updates } = build('COD', false);
    await expect(
      service.resolveDisputeInTx(tx, 'refund-1', { approved: true }),
    ).rejects.toBeInstanceOf(CodRefundNotSettledError);
    expect(updates).toHaveLength(0);
    expect(recordCustomerRefundOut).not.toHaveBeenCalled();
  });

  it('approves once the carrier has settled', async () => {
    const { tx, updates } = build('COD', true);
    await service.resolveDisputeInTx(tx, 'refund-1', { approved: true });
    expect(updates[0]).toMatchObject({ status: 'SUCCEEDED', amountMinor: 68_000 });
    expect(recordCustomerRefundOut).toHaveBeenCalledTimes(1);
  });

  it('never holds a prepaid order back', async () => {
    const { tx } = build('VNPAY', false);
    await service.resolveDisputeInTx(tx, 'refund-1', { approved: true });
    expect(recordCustomerRefundOut).toHaveBeenCalledTimes(1);
  });

  it('still lets the desk reject before settlement', async () => {
    const { tx, updates } = build('COD', false);
    await service.resolveDisputeInTx(tx, 'refund-1', { approved: false, notes: 'Thiếu ảnh' });
    expect(updates[0]).toMatchObject({ status: 'FAILED' });
    expect(updates[1]).toMatchObject({ status: 'DELIVERED', escrowStatus: 'HOLDING' });
  });

  it('refuses to start a retrieval before settlement', async () => {
    const { tx, updates } = build('COD', false);
    await expect(service.markReturnRequiredInTx(tx, 'refund-1')).rejects.toBeInstanceOf(
      CodRefundNotSettledError,
    );
    expect(updates).toHaveLength(0);
  });

  it('starts a retrieval after settlement', async () => {
    const { tx, updates } = build('COD', true);
    await service.markReturnRequiredInTx(tx, 'refund-1');
    expect(updates[0]).toMatchObject({ isReturnRequired: true });
  });
});
