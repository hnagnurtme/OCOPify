import { describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import type * as schema from '@/core/database/schema/index.js';
import type { FinancialLedgerService } from '@/modules/payments/ledger/financial-ledger.service.js';
import { settleCancelRefund } from '@/modules/payments/refunds/cancel-refund.js';

/** A cancelled paid order must be refunded at once, not left as a `PENDING` row. */
describe('settleCancelRefund', () => {
  const now = new Date('2026-11-06T10:00:00.000Z');
  const order = { id: 'order-1', buyerId: 'buyer-1' } as unknown as schema.Order;
  const subOrder = { id: 'sub-1', vendorId: 'vendor-1' } as unknown as schema.SubOrder;

  function fake(payment: Record<string, unknown> | undefined) {
    const inserted: Record<string, unknown>[] = [];
    const updated: Record<string, unknown>[] = [];
    const tx = {
      select: vi.fn(() => ({
        from: () => ({ where: () => ({ limit: () => Promise.resolve(payment ? [payment] : []) }) }),
      })),
      insert: vi.fn(() => ({
        values: (row: Record<string, unknown>) => {
          inserted.push(row);
          return { returning: () => Promise.resolve([{ id: 'refund-1', ...row }]) };
        },
      })),
      update: vi.fn(() => ({
        set: (row: Record<string, unknown>) => {
          updated.push(row);
          return { where: () => Promise.resolve() };
        },
      })),
    };
    const ledger = { recordCustomerRefundOut: vi.fn(() => Promise.resolve()) };
    return {
      tx: tx as unknown as Tx,
      ledger: ledger as unknown as FinancialLedgerService,
      inserted,
      updated,
      record: ledger.recordCustomerRefundOut,
    };
  }

  const input = {
    order,
    refundCode: 'RFD-1',
    amountMinor: 328_000,
    reason: 'USER_CANCEL' as const,
    notes: 'ghi chú',
    now,
  };

  it('writes the refund as SUCCEEDED with the payment provider, then the ledger and escrow', async () => {
    const { tx, ledger, inserted, updated, record } = fake({ id: 'pay-1', provider: 'VNPAY' });

    await settleCancelRefund(tx, ledger, { ...input, subOrder });

    expect(inserted[0]).toMatchObject({
      status: 'SUCCEEDED',
      provider: 'VNPAY',
      paymentId: 'pay-1',
      subOrderId: 'sub-1',
      refundDestinationType: 'ORIGINAL_PAYMENT',
      processedAt: now,
    });
    expect(record).toHaveBeenCalledTimes(1);
    expect(updated).toEqual([{ escrowStatus: 'REFUNDED', updatedAt: now }]);
  });

  it('still settles a whole-order cancel when no succeeded payment row is found', async () => {
    const { tx, ledger, inserted, record } = fake(undefined);

    await settleCancelRefund(tx, ledger, input);

    expect(inserted[0]).toMatchObject({ status: 'SUCCEEDED', provider: null, subOrderId: null });
    expect(record).toHaveBeenCalledTimes(1);
  });
});
