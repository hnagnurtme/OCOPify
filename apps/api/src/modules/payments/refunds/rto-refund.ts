import { randomInt } from 'node:crypto';

import { and, desc, eq } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';
import type { FinancialLedgerService } from '@/modules/payments/ledger/financial-ledger.service.js';
import { insertOrderLifecycleNotification } from '@/modules/user-profile/index.js';

/**
 * Refund of a prepaid parcel the carrier brought back undelivered (RTO,
 * DR-0057 A3). The refund opens `PENDING` when the parcel reaches the vendor
 * and freezes the escrow; it settles once the dispute desk rules whose fault
 * the failed delivery was:
 *
 * - `CUSTOMER_FAULT`: the buyer gets the payable minus the outbound and return
 *   legs; that charge moves from escrow to shipping clearing to pay the carrier.
 * - `CARRIER_FAULT`: the buyer gets everything back; the carrier owes the fee.
 *
 * COD parcels have no money at the platform, so nothing opens for them.
 */
export async function openRtoRefund(
  tx: Tx,
  input: { order: schema.Order; subOrder: schema.SubOrder; now: Date },
): Promise<schema.Refund | null> {
  const { order, subOrder, now } = input;
  if (order.selectedPaymentMethod === 'COD') return null;
  if (subOrder.escrowStatus !== 'HOLDING') return null;

  const [existing] = await tx
    .select({ id: schema.refunds.id })
    .from(schema.refunds)
    .where(
      and(eq(schema.refunds.subOrderId, subOrder.id), eq(schema.refunds.reason, 'RTO_RETURNED')),
    )
    .limit(1);
  if (existing) return null;

  const [payment] = await tx
    .select()
    .from(schema.payments)
    .where(and(eq(schema.payments.orderId, order.id), eq(schema.payments.status, 'SUCCEEDED')))
    .orderBy(desc(schema.payments.createdAt))
    .limit(1);

  const [refund] = await tx
    .insert(schema.refunds)
    .values({
      refundCode: `RFD-${subOrder.subOrderCode}-${String(randomInt(1000, 9999))}`,
      orderId: order.id,
      subOrderId: subOrder.id,
      paymentId: payment?.id ?? null,
      buyerId: order.buyerId,
      vendorId: subOrder.vendorId,
      amountMinor: subOrder.payableMinor,
      reason: 'RTO_RETURNED',
      status: 'PENDING',
      provider: payment?.provider ?? null,
      isReturnRequired: false,
      refundDestinationType: 'ORIGINAL_PAYMENT',
      notes:
        'Kiện hàng chuyển hoàn do giao không thành công. Chờ thẩm định lỗi để chốt số tiền hoàn.',
    })
    .returning();
  if (!refund) throw new Error('Không thể tạo bản ghi hoàn tiền chuyển hoàn.');

  await tx
    .update(schema.subOrders)
    .set({ escrowStatus: 'FROZEN', updatedAt: now })
    .where(eq(schema.subOrders.id, subOrder.id));

  return refund;
}

export type RtoVerdict = 'CUSTOMER_FAULT' | 'CARRIER_FAULT';

export interface RtoRefundSettlement {
  refundId: string;
  /** Netted from the refund to pay the carrier's two legs. */
  chargedMinor: number;
  refundedMinor: number;
}

/** Customer's share of the round trip: never more than the money held for the parcel. */
export function rtoCustomerCharge(
  verdict: RtoVerdict,
  feeMinor: number,
  heldMinor: number,
): number {
  if (verdict !== 'CUSTOMER_FAULT') return 0;
  return Math.max(0, Math.min(feeMinor, heldMinor));
}

/**
 * Settles the open RTO refund of a sub-order with the desk's verdict.
 * `null` when the parcel had no refund to settle (COD, escrow already gone).
 */
export async function settleRtoRefund(
  tx: Tx,
  ledger: FinancialLedgerService,
  input: { subOrderId: string; verdict: RtoVerdict; feeMinor: number; now: Date },
): Promise<RtoRefundSettlement | null> {
  const { verdict, feeMinor, now } = input;

  const [refund] = await tx
    .select()
    .from(schema.refunds)
    .where(
      and(
        eq(schema.refunds.subOrderId, input.subOrderId),
        eq(schema.refunds.reason, 'RTO_RETURNED'),
        eq(schema.refunds.status, 'PENDING'),
      ),
    )
    .limit(1)
    .for('update');
  if (!refund) return null;

  const [subOrder] = await tx
    .select()
    .from(schema.subOrders)
    .where(eq(schema.subOrders.id, input.subOrderId))
    .limit(1);
  const [order] = await tx
    .select()
    .from(schema.orders)
    .where(eq(schema.orders.id, refund.orderId))
    .limit(1);
  if (!subOrder || !order) throw new Error('Không tìm thấy đơn hàng của khoản hoàn chuyển hoàn.');

  const chargedMinor = rtoCustomerCharge(verdict, feeMinor, refund.amountMinor);
  const refundedMinor = refund.amountMinor - chargedMinor;

  if (chargedMinor > 0) {
    const common = {
      entryType: 'SHIPPING_CLEARING' as const,
      amountMinor: chargedMinor,
      orderId: order.id,
      subOrderId: subOrder.id,
      vendorId: subOrder.vendorId,
      buyerId: order.buyerId,
      refundId: refund.id,
    };
    await ledger.appendFinancialEntry(tx, {
      ...common,
      direction: 'DEBIT',
      accountBucket: 'PLATFORM_ESCROW',
      description: `Trích quỹ Escrow trả cước hai chiều kiện chuyển hoàn ${subOrder.subOrderCode} (lỗi khách)`,
      dedupeKey: `RTO_CUSTOMER_CHARGE_DEBIT:REFUND:${refund.id}`,
    });
    await ledger.appendFinancialEntry(tx, {
      ...common,
      direction: 'CREDIT',
      accountBucket: 'PLATFORM_SHIPPING_CLEARING',
      description: `Cước hai chiều kiện chuyển hoàn ${subOrder.subOrderCode} khấu trừ từ tiền hoàn của khách`,
      dedupeKey: `RTO_CUSTOMER_CHARGE_CREDIT:REFUND:${refund.id}`,
    });
  }

  const verdictNote =
    verdict === 'CUSTOMER_FAULT'
      ? `Lỗi khách: khấu trừ cước hai chiều ${String(chargedMinor)}₫.`
      : 'Lỗi đơn vị vận chuyển: hoàn toàn bộ.';

  if (refundedMinor > 0) {
    const [settled] = await tx
      .update(schema.refunds)
      .set({
        amountMinor: refundedMinor,
        status: 'SUCCEEDED',
        processedAt: now,
        notes: `Hoàn tiền kiện chuyển hoàn. ${verdictNote}`,
        updatedAt: now,
      })
      .where(eq(schema.refunds.id, refund.id))
      .returning();
    if (!settled) throw new Error('Không thể chốt khoản hoàn chuyển hoàn.');

    await ledger.recordCustomerRefundOut(tx, { order, subOrder, refund: settled });
    await insertOrderLifecycleNotification(tx, {
      userId: order.buyerId,
      orderCode: order.orderCode,
      subOrderCode: subOrder.subOrderCode,
      event: 'ORDER_REFUNDED',
      refundAmountMinor: refundedMinor,
    });
  } else {
    await tx
      .update(schema.refunds)
      .set({
        status: 'FAILED',
        notes: `Cước hai chiều bằng toàn bộ số tiền đã trả, không còn tiền hoàn. ${verdictNote}`,
        updatedAt: now,
      })
      .where(eq(schema.refunds.id, refund.id));
  }

  await tx
    .update(schema.subOrders)
    .set({ escrowStatus: 'REFUNDED', updatedAt: now })
    .where(eq(schema.subOrders.id, subOrder.id));

  return { refundId: refund.id, chargedMinor, refundedMinor };
}
