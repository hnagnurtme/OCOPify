import { and, eq } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';
import type { FinancialLedgerService } from '@/modules/payments/ledger/financial-ledger.service.js';

export interface SettleCancelRefundInput {
  order: schema.Order;
  /** Set for a single-package cancel; omitted when the buyer cancels the whole order. */
  subOrder?: schema.SubOrder | undefined;
  refundCode: string;
  amountMinor: number;
  reason: 'USER_CANCEL' | 'VENDOR_REJECT';
  notes: string;
  now: Date;
}

/**
 * Refund for a paid online order that was cancelled before delivery. The money
 * goes back to the original payment at once: the refund is written as
 * `SUCCEEDED`, the escrow is debited in the ledger and the escrow of the
 * cancelled package(s) moves to `REFUNDED`. Writing only a `PENDING` row left
 * the money in escrow with nothing to finish it.
 */
export async function settleCancelRefund(
  tx: Tx,
  ledger: FinancialLedgerService,
  input: SettleCancelRefundInput,
): Promise<schema.Refund> {
  const { order, subOrder, now } = input;

  const [payment] = await tx
    .select()
    .from(schema.payments)
    .where(and(eq(schema.payments.orderId, order.id), eq(schema.payments.status, 'SUCCEEDED')))
    .limit(1);

  const [refund] = await tx
    .insert(schema.refunds)
    .values({
      refundCode: input.refundCode,
      orderId: order.id,
      subOrderId: subOrder?.id ?? null,
      paymentId: payment?.id ?? null,
      buyerId: order.buyerId,
      vendorId: subOrder?.vendorId ?? null,
      amountMinor: input.amountMinor,
      reason: input.reason,
      status: 'SUCCEEDED',
      provider: payment?.provider ?? null,
      isReturnRequired: false,
      refundDestinationType: 'ORIGINAL_PAYMENT',
      notes: input.notes,
      processedAt: now,
    })
    .returning();

  if (!refund) throw new Error('Không thể tạo bản ghi hoàn tiền.');

  await ledger.recordCustomerRefundOut(tx, { order, subOrder: subOrder ?? null, refund });

  await tx
    .update(schema.subOrders)
    .set({ escrowStatus: 'REFUNDED', updatedAt: now })
    .where(
      subOrder === undefined
        ? eq(schema.subOrders.orderId, order.id)
        : eq(schema.subOrders.id, subOrder.id),
    );

  return refund;
}
